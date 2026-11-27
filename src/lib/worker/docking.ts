import { execFile } from "child_process";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import { join } from "path";
import { promisify } from "util";
import { eq } from "drizzle-orm";
import { readArtifact, saveArtifact } from "@/lib/artifacts";
import { db } from "@/lib/db";
import type { DockingBox, DockingMode, InteractionAnnotation } from "@/lib/domain/types";
import type { ClaimedJob } from "@/lib/jobs-queue";
import {
  cancelIfRequested,
  completeJob,
  failJob,
  heartbeatJob,
  markJobEvent,
} from "@/lib/jobs-queue";
import { fetchCompound3dSdf } from "@/lib/providers/pubchem";
import { analysisRuns, dockingJobs, dockingResults } from "@/lib/schema";

const execFileAsync = promisify(execFile);

interface DockingPayload {
  dockingJobId: string;
  structureId: string;
  storageKey: string;
  pdbId: string | null;
  chainId: string;
  ligandCode: string | null;
  box: DockingBox;
  parameters: {
    exhaustiveness: number;
    num_modes: number;
    energy_range: number;
    seed: number;
    cpu: number;
  };
  compounds: Array<{ id: string; cid: string | null; name: string; inchikey: string | null }>;
  controlName?: string | null;
}

interface PipelineMode {
  mode: number;
  affinity_kcal_mol: number;
  rmsd_lower_bound: number;
  rmsd_upper_bound: number;
}

interface PipelineLigand {
  name: string;
  status: "succeeded" | "failed";
  error?: string | null;
  modes?: PipelineMode[];
  poseSdf?: string;
  posePdbqt?: string;
  log?: string;
  interactions?: InteractionAnnotation[];
  redockingRmsd?: number;
  rmsdMethod?: string;
}

interface PipelineResult {
  status: "succeeded" | "partial" | "failed";
  receptor?: { warnings?: string[]; atoms?: number };
  ligands: PipelineLigand[];
  error?: string;
}

function pythonPath(): string {
  if (process.env.DOCKING_PYTHON) return process.env.DOCKING_PYTHON;
  return process.platform === "win32"
    ? join(process.cwd(), "workers", "docking", ".venv", "Scripts", "python.exe")
    : join(process.cwd(), "workers", "docking", ".venv", "bin", "python");
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "ligand";
}

/**
 * Runs one docking job end to end. The worker never trusts filenames from the
 * browser: every path is generated here, under a job-scoped workspace.
 */
export async function runDockingJob(queueJob: ClaimedJob, workerId: string) {
  if (!queueJob.projectId) throw new Error("Docking job has no project");
  const payload = queueJob.payload as unknown as DockingPayload;
  const workspace = join(process.cwd(), ".data", "jobs", queueJob.id);
  await mkdir(workspace, { recursive: true });

  const [dockingJob] = await db
    .select()
    .from(dockingJobs)
    .where(eq(dockingJobs.id, payload.dockingJobId))
    .limit(1);
  if (!dockingJob) throw new Error("Docking job record not found");

  const [run] = await db
    .insert(analysisRuns)
    .values({
      projectId: queueJob.projectId,
      runType: "docking",
      status: "running",
      inputHash: payload.storageKey,
      configJson: {
        engine: "AutoDock Vina",
        engineVersion: "1.2.7",
        dockingJobId: dockingJob.id,
        box: payload.box,
        parameters: payload.parameters,
        compounds: payload.compounds.map((compound) => compound.name),
        control: payload.controlName ?? null,
      },
      toolVersionsJson: { vina: "1.2.7", meeko: "0.8.0", rdkit: "2026.9.2" },
      provenanceJson: [
        {
          provider: "AutoDock Vina",
          version: "1.2.7",
          retrievedAt: new Date().toISOString(),
          sourceUrl: "https://vina.scripps.edu/",
          query: { receptor: payload.pdbId, chain: payload.chainId },
        },
      ],
      startedAt: new Date(),
    })
    .returning();

  if (!run) throw new Error("Could not create the docking analysis run");

  await db
    .update(dockingJobs)
    .set({ status: "running", startedAt: new Date() })
    .where(eq(dockingJobs.id, dockingJob.id));
  await markJobEvent(queueJob.id, "running", "running", "Preparing receptor and ligands");

  const heartbeat = setInterval(() => {
    void heartbeatJob(queueJob.id, workerId).catch(() => undefined);
  }, 20_000);

  try {
    if (await cancelIfRequested(queueJob.id)) {
      await finishCancelled(dockingJob.id, run.id, queueJob.id);
      return;
    }

    const pdb = await readArtifact(payload.storageKey);
    const receptorPath = join(workspace, `${payload.pdbId ?? "receptor"}.pdb`);
    await writeFile(receptorPath, pdb);

    const ligands: Array<{ name: string; sdfPath: string }> = [];
    const failures: string[] = [];
    let controlSdfPath: string | null = null;

    for (const compound of payload.compounds) {
      if (!compound.cid) {
        failures.push(`${compound.name}: no PubChem CID for 3D coordinates`);
        continue;
      }
      try {
        const { sdf } = await fetchCompound3dSdf(compound.cid);
        const sdfPath = join(workspace, `${slug(compound.name)}.sdf`);
        await writeFile(sdfPath, sdf, "utf8");
        ligands.push({ name: compound.name, sdfPath });
        if (payload.controlName && compound.name === payload.controlName) {
          controlSdfPath = sdfPath;
        }
      } catch (error) {
        failures.push(
          `${compound.name}: ${error instanceof Error ? error.message : "3D conformer unavailable"}`
        );
      }
    }

    if (ligands.length === 0) {
      throw new Error(`No ligand could be prepared. ${failures.join("; ")}`);
    }

    const boxPath = join(workspace, "box.json");
    const ligandsPath = join(workspace, "ligands.json");
    await writeFile(boxPath, JSON.stringify(payload.box, null, 2), "utf8");
    await writeFile(ligandsPath, JSON.stringify(ligands, null, 2), "utf8");

    const args = [
      join(process.cwd(), "workers", "docking", "pipeline.py"),
      "--receptor-pdb", receptorPath,
      "--chain", payload.chainId,
      "--box-json", boxPath,
      "--ligands-json", ligandsPath,
      "--outdir", workspace,
      "--exhaustiveness", String(payload.parameters.exhaustiveness),
      "--num-modes", String(payload.parameters.num_modes),
      "--energy-range", String(payload.parameters.energy_range),
      "--seed", String(payload.parameters.seed),
      "--cpu", String(payload.parameters.cpu),
    ];
    if (payload.controlName) args.push("--control-name", payload.controlName);
    if (payload.ligandCode) {
      args.push(
        "--reference-residue",
        payload.ligandCode,
        "--reference-pdb",
        receptorPath
      );
      if (controlSdfPath) args.push("--template-sdf", controlSdfPath);
    }

    const { stdout, stderr } = await execFileAsync(pythonPath(), args, {
      timeout: 30 * 60 * 1000,
      maxBuffer: 20 * 1024 * 1024,
    });
    await writeFile(join(workspace, "pipeline.log"), `${stdout}\n${stderr}`, "utf8");

    if (await cancelIfRequested(queueJob.id)) {
      await finishCancelled(dockingJob.id, run.id, queueJob.id);
      return;
    }

    const pipeline = JSON.parse(
      await readFile(join(workspace, "pipeline-result.json"), "utf8")
    ) as PipelineResult;

    let inserted = 0;
    for (const ligand of pipeline.ligands) {
      if (ligand.status !== "succeeded" || !ligand.modes?.length) {
        failures.push(`${ligand.name}: ${ligand.error ?? "no poses"}`);
        continue;
      }
      const compound = payload.compounds.find((row) => row.name === ligand.name);
      if (!compound) continue;

      let poseKey: string | null = null;
      if (ligand.poseSdf) {
        const poseSdf = await readFile(ligand.poseSdf);
        const saved = await saveArtifact(queueJob.projectId, `${slug(ligand.name)}-pose1.sdf`, poseSdf);
        poseKey = saved.key;
      }
      if (ligand.posePdbqt) {
        const posePdbqt = await readFile(ligand.posePdbqt);
        await saveArtifact(queueJob.projectId, `${slug(ligand.name)}-pose1.pdbqt`, posePdbqt);
      }
      if (ligand.log) {
        try {
          const log = await readFile(ligand.log);
          await saveArtifact(queueJob.projectId, `${slug(ligand.name)}-vina.log`, log);
        } catch {
          // A missing log is not a reason to discard a valid pose.
        }
      }

      const modes: DockingMode[] = ligand.modes.map((mode) => ({
        mode: mode.mode,
        affinityKcalMol: mode.affinity_kcal_mol,
        rmsdLowerBound: mode.rmsd_lower_bound,
        rmsdUpperBound: mode.rmsd_upper_bound,
      }));

      await db.insert(dockingResults).values(
        ligand.modes.map((mode) => ({
          jobId: dockingJob.id,
          compoundId: compound.id,
          poseIndex: mode.mode,
          affinity: mode.affinity_kcal_mol,
          rmsdLowerBound: mode.rmsd_lower_bound,
          rmsdUpperBound: mode.rmsd_upper_bound,
          poseStorageKey: mode.mode === 1 ? poseKey : null,
          interactionsJson: mode.mode === 1 ? (ligand.interactions ?? []) : null,
          modesJson: mode.mode === 1 ? modes : null,
          referenceRmsd: mode.mode === 1 ? ligand.redockingRmsd ?? null : null,
          rmsdMethod: mode.mode === 1 ? ligand.rmsdMethod ?? null : null,
        }))
      );
      inserted += 1;
    }

    const status =
      inserted === 0 ? "failed" : inserted < payload.compounds.length ? "partial" : "succeeded";
    const finishedAt = new Date();

    await db
      .update(dockingJobs)
      .set({
        status,
        finishedAt,
        ...(status === "failed"
          ? {
              errorJson: {
                message: "Docking produced no usable poses",
                detail: failures.join("; ").slice(0, 2000),
              },
            }
          : {}),
      })
      .where(eq(dockingJobs.id, dockingJob.id));

    const bestByLigand = pipeline.ligands
      .filter((ligand) => ligand.status === "succeeded" && ligand.modes?.length)
      .map((ligand) => ({
        ligand: ligand.name,
        best: Math.min(...ligand.modes!.map((mode) => mode.affinity_kcal_mol)),
      }));

    await db
      .update(analysisRuns)
      .set({
        status: status === "failed" ? "failed" : status === "partial" ? "partial" : "succeeded",
        finishedAt,
        summaryJson: {
          ligands: inserted,
          requested: payload.compounds.length,
          best: bestByLigand,
          controlRmsd:
            pipeline.ligands.find((ligand) => ligand.name === payload.controlName)?.redockingRmsd ??
            null,
          failures,
        },
        ...(status === "failed"
          ? {
              errorJson: {
                message: "Docking produced no usable poses",
                detail: failures.join("; ").slice(0, 2000),
              },
            }
          : {}),
      })
      .where(eq(analysisRuns.id, run.id));

    await markJobEvent(
      queueJob.id,
      "running",
      status === "failed" ? "failed" : "succeeded",
      `Docking finished: ${inserted}/${payload.compounds.length} ligands`,
      { failures }
    );

    if (status === "failed") {
      await failJob(queueJob.id, "Docking produced no usable poses", failures.join("; "));
    } else {
      await completeJob(queueJob.id);
    }
  } finally {
    clearInterval(heartbeat);
    await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function finishCancelled(dockingJobId: string, runId: string, queueJobId: string) {
  await db
    .update(dockingJobs)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(eq(dockingJobs.id, dockingJobId));
  await db
    .update(analysisRuns)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(eq(analysisRuns.id, runId));
  await markJobEvent(queueJobId, "running", "cancelled", "Cancelled before completion");
}
