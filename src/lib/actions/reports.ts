"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray } from "drizzle-orm";
import { saveJsonArtifact } from "@/lib/artifacts";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { DEFAULT_SCORING, type ScoringConfig } from "@/lib/domain/types";
import { analysisRuns, dataAssets, reports } from "@/lib/schema";
import { buildManifest, manifestChecksum } from "@/lib/science/manifest";

export async function generateReportAction(projectId: string) {
  const { project, session } = await requireProject(projectId);

  const [runs, assets, rankingRuns] = await Promise.all([
    db
      .select()
      .from(analysisRuns)
      .where(
        and(
          eq(analysisRuns.projectId, project.id),
          inArray(analysisRuns.status, ["succeeded", "partial"])
        )
      )
      .orderBy(desc(analysisRuns.createdAt)),
    db.select().from(dataAssets).where(eq(dataAssets.projectId, project.id)),
    db
      .select()
      .from(analysisRuns)
      .where(and(eq(analysisRuns.projectId, project.id), eq(analysisRuns.runType, "ranking")))
      .orderBy(desc(analysisRuns.createdAt))
      .limit(1),
  ]);

  if (runs.length === 0) {
    return { ok: false as const, error: "Run at least one analysis before generating a report." };
  }

  // A report is generated from the latest successful run of each type, not from
  // every historical re-run. The manifest therefore describes exactly the
  // analysis chain the report presents.
  const latestByType = new Map<string, (typeof runs)[number]>();
  for (const run of runs) {
    if (run.runType === "report") continue;
    if (!latestByType.has(run.runType)) latestByType.set(run.runType, run);
  }
  const selectedRuns = [...latestByType.values()];

  const scoring =
    (rankingRuns[0]?.configJson as { scoring?: ScoringConfig } | null)?.scoring ?? DEFAULT_SCORING;

  const providerLabels: Record<string, string> = {
    string: "STRING",
    reactome: "Reactome",
    mygene: "MyGene.info",
    europepmc: "Europe PMC",
    vina: "AutoDock Vina",
    meeko: "Meeko",
    rdkit: "RDKit",
    node: "Node.js",
    rubric: "Scoring rubric",
  };
  const providerVersions: Record<string, string> = {};
  for (const run of selectedRuns) {
    for (const [provider, version] of Object.entries(run.toolVersionsJson ?? {})) {
      if (typeof version !== "string" || version.length >= 80) continue;
      providerVersions[providerLabels[provider] ?? provider] = version;
    }
    for (const provenance of run.provenanceJson ?? []) {
      if (provenance.version) providerVersions[provenance.provider] = provenance.version;
    }
  }

  const manifest = buildManifest({
    project: { id: project.id, name: project.name, organism: project.organismName },
    runs: selectedRuns.map((run) => ({
      id: run.id,
      type: run.runType,
      status: run.status,
      ...(run.inputHash ? { inputHash: run.inputHash } : {}),
      ...(run.configJson ? { config: run.configJson } : {}),
      ...(run.toolVersionsJson ? { toolVersions: run.toolVersionsJson } : {}),
      ...(run.startedAt ? { startedAt: run.startedAt.toISOString() } : {}),
      ...(run.finishedAt ? { finishedAt: run.finishedAt.toISOString() } : {}),
    })),
    assets: assets.map((asset) => ({
      id: asset.id,
      filename: asset.filename,
      sha256: asset.sha256,
      bytes: asset.sizeBytes,
      ...(asset.sourceUri ? { sourceUri: asset.sourceUri } : {}),
    })),
    providerVersions,
    scoring,
    appVersion: "biotarget-ai/1.0.0",
  });

  const [reportRun] = await db
    .insert(analysisRuns)
    .values({
      projectId: project.id,
      runType: "report",
      status: "succeeded",
      inputHash: manifestChecksum(manifest),
      configJson: { format: "html", includesManifest: true },
      toolVersionsJson: { manifest: "biotarget.manifest/1.0" },
      summaryJson: { checksum: manifestChecksum(manifest), runs: selectedRuns.length },
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();

  const artifact = await saveJsonArtifact(project.id, `manifest-${Date.now()}.json`, manifest);
  const [report] = await db
    .insert(reports)
    .values({
      projectId: project.id,
      runId: reportRun?.id,
      format: "html",
      storageKey: artifact.key,
      manifestJson: manifest,
    })
    .returning();

  if (!report) return { ok: false as const, error: "Could not save the report." };

  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: "report.generated",
    objectType: "report",
    objectId: report.id,
    metadata: { checksum: manifestChecksum(manifest) },
  });

  revalidatePath(`/projects/${project.id}/reports`);
  return { ok: true as const, reportId: report.id };
}

export async function deleteReportAction(projectId: string, reportId: string) {
  const { project } = await requireProject(projectId);
  await db
    .delete(reports)
    .where(and(eq(reports.id, reportId), eq(reports.projectId, project.id)));
  revalidatePath(`/projects/${project.id}/reports`);
  return { ok: true as const };
}
