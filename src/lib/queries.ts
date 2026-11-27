import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { RunType } from "@/lib/domain/types";
import {
  analysisRuns,
  compounds,
  dataAssets,
  dockingJobs,
  dockingResults,
  geneMappings,
  literatureCounts,
  networkEdges,
  networkNodes,
  pathwayResults,
  proteinStructures,
  reports,
  targetRankings,
  jobs,
} from "@/lib/schema";

export async function getLatestRun(projectId: string, runType: RunType) {
  const [run] = await db
    .select()
    .from(analysisRuns)
    .where(
      and(
        eq(analysisRuns.projectId, projectId),
        eq(analysisRuns.runType, runType),
        inArray(analysisRuns.status, ["succeeded", "partial"])
      )
    )
    .orderBy(desc(analysisRuns.createdAt))
    .limit(1);
  return run ?? null;
}

export async function getLatestAsset(projectId: string) {
  const [asset] = await db
    .select()
    .from(dataAssets)
    .where(
      and(
        eq(dataAssets.projectId, projectId),
        inArray(dataAssets.assetType, ["gene_list", "deg_table"])
      )
    )
    .orderBy(desc(dataAssets.createdAt))
    .limit(1);
  return asset ?? null;
}

export async function getMappings(projectId: string, assetId?: string) {
  const conditions = [eq(geneMappings.projectId, projectId)];
  if (assetId) conditions.push(eq(geneMappings.assetId, assetId));
  return db
    .select()
    .from(geneMappings)
    .where(and(...conditions))
    .orderBy(geneMappings.inputIdentifier);
}

export async function getMappingCounts(projectId: string) {
  const rows = await db
    .select({
      status: geneMappings.mappingStatus,
      count: sql<number>`count(*)::int`,
    })
    .from(geneMappings)
    .where(eq(geneMappings.projectId, projectId))
    .groupBy(geneMappings.mappingStatus);
  return Object.fromEntries(rows.map((row) => [row.status, row.count])) as Record<string, number>;
}

export async function getNetwork(projectId: string) {
  const run = await getLatestRun(projectId, "network");
  if (!run) return null;
  const [nodes, edges] = await Promise.all([
    db.select().from(networkNodes).where(eq(networkNodes.runId, run.id)),
    db.select().from(networkEdges).where(eq(networkEdges.runId, run.id)),
  ]);
  return { run, nodes, edges };
}

export async function getPathways(projectId: string) {
  const run = await getLatestRun(projectId, "pathway");
  if (!run) return null;
  const rows = await db
    .select()
    .from(pathwayResults)
    .where(eq(pathwayResults.runId, run.id))
    .orderBy(pathwayResults.adjustedPValue);
  return { run, pathways: rows };
}

export async function getLiterature(projectId: string) {
  const run = await getLatestRun(projectId, "literature");
  if (!run) return null;
  const rows = await db
    .select()
    .from(literatureCounts)
    .where(eq(literatureCounts.runId, run.id))
    .orderBy(desc(literatureCounts.hitCount));
  return { run, counts: rows };
}

export async function getRanking(projectId: string) {
  const run = await getLatestRun(projectId, "ranking");
  if (!run) return null;
  const rows = await db
    .select()
    .from(targetRankings)
    .where(eq(targetRankings.runId, run.id))
    .orderBy(targetRankings.rank);
  return { run, targets: rows };
}

export async function getStructures(projectId: string) {
  return db
    .select()
    .from(proteinStructures)
    .where(eq(proteinStructures.projectId, projectId))
    .orderBy(desc(proteinStructures.createdAt));
}

export async function getCompounds(projectId: string) {
  return db
    .select()
    .from(compounds)
    .where(eq(compounds.projectId, projectId))
    .orderBy(compounds.name);
}

export async function getDockingJobs(projectId: string) {
  return db
    .select()
    .from(dockingJobs)
    .where(eq(dockingJobs.projectId, projectId))
    .orderBy(desc(dockingJobs.createdAt));
}

export async function getDockingJob(projectId: string, jobId: string) {
  const [job] = await db
    .select()
    .from(dockingJobs)
    .where(and(eq(dockingJobs.id, jobId), eq(dockingJobs.projectId, projectId)))
    .limit(1);
  if (!job) return null;
  const results = await db
    .select({
      result: dockingResults,
      compound: compounds,
    })
    .from(dockingResults)
    .innerJoin(compounds, eq(dockingResults.compoundId, compounds.id))
    .where(eq(dockingResults.jobId, job.id))
    .orderBy(dockingResults.poseIndex);
  return { job, results };
}

export async function getReports(projectId: string) {
  return db
    .select()
    .from(reports)
    .where(eq(reports.projectId, projectId))
    .orderBy(desc(reports.createdAt));
}

export async function getProjectJobs(projectId: string, limit = 10) {
  return db
    .select()
    .from(jobs)
    .where(eq(jobs.projectId, projectId))
    .orderBy(desc(jobs.createdAt))
    .limit(limit);
}

export interface ProjectOverview {
  mappingCounts: Record<string, number>;
  latest: Record<string, typeof analysisRuns.$inferSelect | null>;
  structureCount: number;
  compoundCount: number;
  dockingCount: number;
  reportCount: number;
  assetCount: number;
}

export async function getProjectOverview(projectId: string): Promise<ProjectOverview> {
  const types: RunType[] = ["mapping", "network", "pathway", "literature", "ranking", "docking", "report"];
  const latestEntries = await Promise.all(
    types.map(async (type) => [type, await getLatestRun(projectId, type)] as const)
  );
  const [
    mappingCounts,
    structureRows,
    compoundRows,
    dockingRows,
    reportRows,
    assetRows,
  ] = await Promise.all([
    getMappingCounts(projectId),
    db.select({ count: sql<number>`count(*)::int` }).from(proteinStructures).where(eq(proteinStructures.projectId, projectId)),
    db.select({ count: sql<number>`count(*)::int` }).from(compounds).where(eq(compounds.projectId, projectId)),
    db.select({ count: sql<number>`count(*)::int` }).from(dockingJobs).where(eq(dockingJobs.projectId, projectId)),
    db.select({ count: sql<number>`count(*)::int` }).from(reports).where(eq(reports.projectId, projectId)),
    db.select({ count: sql<number>`count(*)::int` }).from(dataAssets).where(eq(dataAssets.projectId, projectId)),
  ]);

  return {
    mappingCounts,
    latest: Object.fromEntries(latestEntries),
    structureCount: structureRows[0]?.count ?? 0,
    compoundCount: compoundRows[0]?.count ?? 0,
    dockingCount: dockingRows[0]?.count ?? 0,
    reportCount: reportRows[0]?.count ?? 0,
    assetCount: assetRows[0]?.count ?? 0,
  };
}
