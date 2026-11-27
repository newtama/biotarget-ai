"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { readArtifact } from "@/lib/artifacts";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { enqueueJob } from "@/lib/jobs";
import { compounds, dockingJobs, proteinStructures } from "@/lib/schema";
import { deriveBoxFromPdb, listPdbLigands } from "@/lib/science/pdb";
import { dockingConfigSchema } from "@/lib/validation";

export async function createDockingJobAction(projectId: string, formData: FormData) {
  const { project, session } = await requireProject(projectId);

  const parsed = dockingConfigSchema.safeParse({
    structureId: formData.get("structureId"),
    compoundIds: formData.getAll("compoundIds").map(String),
    boxSource: formData.get("boxSource") ?? "co_crystal",
    centerX: formData.get("centerX") ?? 0,
    centerY: formData.get("centerY") ?? 0,
    centerZ: formData.get("centerZ") ?? 0,
    sizeX: formData.get("sizeX") ?? 22,
    sizeY: formData.get("sizeY") ?? 22,
    sizeZ: formData.get("sizeZ") ?? 22,
    exhaustiveness: formData.get("exhaustiveness") ?? 8,
    numModes: formData.get("numModes") ?? 9,
    energyRange: formData.get("energyRange") ?? 4,
    seed: formData.get("seed") ?? 42,
    cpu: formData.get("cpu") ?? 4,
  });

  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the docking parameters." };
  }

  const [structure] = await db
    .select()
    .from(proteinStructures)
    .where(and(eq(proteinStructures.id, parsed.data.structureId), eq(proteinStructures.projectId, project.id)))
    .limit(1);
  if (!structure?.storageKey) return { ok: false as const, error: "Select a structure first." };

  const selectedCompounds = await db
    .select()
    .from(compounds)
    .where(and(eq(compounds.projectId, project.id), inArray(compounds.id, parsed.data.compoundIds)));
  if (selectedCompounds.length === 0) {
    return { ok: false as const, error: "Select at least one compound." };
  }

  let box;
  if (parsed.data.boxSource === "co_crystal") {
    const pdb = (await readArtifact(structure.storageKey)).toString("utf8");
    const requestedLigand = String(formData.get("ligandCode") ?? "");
    const ligands = listPdbLigands(pdb);
    const ligand =
      ligands.find((entry) => entry.code === requestedLigand) ??
      ligands.find((entry) => entry.chain === structure.chainId) ??
      ligands[0];
    if (!ligand) {
      return { ok: false as const, error: "No co-crystal ligand found. Define the box manually." };
    }
    box = deriveBoxFromPdb(pdb, structure.chainId ?? ligand.chain, ligand.code);
    if (!box) return { ok: false as const, error: "Could not derive a box from the selected ligand." };
  } else {
    box = {
      center: { x: parsed.data.centerX, y: parsed.data.centerY, z: parsed.data.centerZ },
      size: { x: parsed.data.sizeX, y: parsed.data.sizeY, z: parsed.data.sizeZ },
      source: { type: "manual" as const, note: "Manually defined by the researcher" },
    };
  }

  const parameters = {
    exhaustiveness: parsed.data.exhaustiveness,
    num_modes: parsed.data.numModes,
    energy_range: parsed.data.energyRange,
    seed: parsed.data.seed,
    cpu: parsed.data.cpu,
  };

  const [job] = await db
    .insert(dockingJobs)
    .values({
      projectId: project.id,
      structureId: structure.id,
      status: "queued",
      engine: "AutoDock Vina",
      engineVersion: "1.2.7",
      parametersJson: parameters,
      boxJson: box,
      seed: parsed.data.seed,
      compoundCount: selectedCompounds.length,
      warningJson: [
        "Vina scores are scoring-function outputs, not experimental binding affinities.",
        "The search box, receptor preparation and ligand protonation are stored with this job.",
      ],
    })
    .returning();

  if (!job) return { ok: false as const, error: "Could not create the docking job." };

  const { job: queueJob } = await enqueueJob({
    projectId: project.id,
    type: "docking",
    payload: {
      dockingJobId: job.id,
      structureId: structure.id,
      storageKey: structure.storageKey,
      pdbId: structure.pdbId,
      chainId: structure.chainId ?? "A",
      ligandCode: box.source.type === "co_crystal_ligand" ? box.source.residue : null,
      box,
      parameters,
      compounds: selectedCompounds.map((compound) => ({
        id: compound.id,
        cid: compound.sourceId,
        name: compound.name,
        inchikey: compound.inchikey,
      })),
      controlName: selectedCompounds.find((compound) => compound.isControl)?.name ?? null,
    },
    idempotencyKey: `docking:${job.id}`,
  });

  if (!queueJob) {
    await db
      .update(dockingJobs)
      .set({ status: "failed", errorJson: { message: "Could not enqueue the docking job" } })
      .where(eq(dockingJobs.id, job.id));
    return { ok: false as const, error: "Could not enqueue the docking job. Try again." };
  }

  await db.update(dockingJobs).set({ queueJobId: queueJob.id }).where(eq(dockingJobs.id, job.id));

  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: "docking.queued",
    objectType: "docking_job",
    objectId: job.id,
    metadata: {
      pdbId: structure.pdbId,
      chain: structure.chainId,
      compounds: selectedCompounds.length,
      box,
      parameters,
      queueJobId: queueJob.id,
    },
  });

  revalidatePath(`/projects/${project.id}/docking`);
  return { ok: true as const, jobId: job.id };
}
