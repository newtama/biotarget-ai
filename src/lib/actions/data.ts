"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray } from "drizzle-orm";
import { saveArtifact } from "@/lib/artifacts";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { DEFAULT_SCORING } from "@/lib/domain/types";
import type { DegRow } from "@/lib/domain/types";
import { countLiterature } from "@/lib/providers/europepmc";
import { mapGenes } from "@/lib/providers/mygene";
import { fetchReactomeEnrichment } from "@/lib/providers/reactome";
import { fetchStringNetwork } from "@/lib/providers/string";
import {
  analysisRuns,
  dataAssets,
  geneMappings,
  literatureCounts,
  networkEdges,
  networkNodes,
  pathwayResults,
  targetRankings,
} from "@/lib/schema";
import { scoreTargets } from "@/lib/science/scoring";
import { parseDelimited, parseGeneTable, suggestColumn } from "@/lib/science/tabular";


function one<T>(rows: T[]): T {
  const row = rows[0];
  if (!row) throw new Error("Expected one inserted row");
  return row;
}

const MAX_IDENTIFIERS = 250;
const MAX_MAPPING_REQUESTS = 100;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

interface ImportPreview {
  ok: boolean;
  error?: string;
  headers?: string[];
  sample?: string[][];
  delimiter?: string;
  rowCount?: number;
  detectedType?: "gene_list" | "deg_table";
  suggestions?: {
    identifier?: string;
    log2fc?: string;
    padj?: string;
    basemean?: string;
  };
  duplicates?: string[];
  invalidRows?: Array<{ row: number; value: string; reason: string }>;
  numericWarnings?: string[];
}

async function readImportText(formData: FormData): Promise<{
  text: string;
  filename: string;
  buffer: Buffer;
}> {
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error("File is larger than 2 MB. Split the list or upload a smaller table.");
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    return { text: buffer.toString("utf8"), filename: file.name, buffer };
  }
  const text = String(formData.get("text") ?? "");
  if (!text.trim()) throw new Error("Paste at least one identifier or choose a file.");
  const buffer = Buffer.from(text, "utf8");
  return { text, filename: String(formData.get("filename") || "gene-list.txt"), buffer };
}

/**
 * A pasted one-column list has no header. Add one so the parser can apply the
 * same column-mapping path as a CSV, without guessing at the first gene.
 */
function normaliseListInput(text: string): string {
  const first = text.split(/\r?\n/).find((line) => line.trim());
  if (!first) return text;
  const hasDelimiter = /[,\t;|]/.test(first);
  const looksLikeHeader = /^(gene|genes|symbol|gene_symbol|entrez|entrez_id|ensembl|uniprot|id)$/i.test(
    first.trim()
  );
  if (!hasDelimiter && !looksLikeHeader) return `gene\n${text}`;
  return text;
}

export async function previewImportAction(
  projectId: string,
  formData: FormData
): Promise<ImportPreview> {
  await requireProject(projectId);
  try {
    const { text } = await readImportText(formData);
    const table = parseDelimited(normaliseListInput(text));
    const identifier = suggestColumn(table.headers, "identifier");
    const log2fc = suggestColumn(table.headers, "log2fc");
    const padj = suggestColumn(table.headers, "padj");
    const basemean = suggestColumn(table.headers, "basemean");
    if (!identifier) {
      return {
        ok: false,
        error: `No identifier column detected. Available columns: ${table.headers.join(", ")}.`,
        headers: table.headers,
        sample: table.rows.slice(0, 8),
      };
    }
    const parsed = parseGeneTable(normaliseListInput(text), {
      identifierColumn: identifier,
      ...(log2fc ? { log2FoldChangeColumn: log2fc } : {}),
      ...(padj ? { adjustedPValueColumn: padj } : {}),
      ...(basemean ? { baseMeanColumn: basemean } : {}),
    });
    return {
      ok: true,
      headers: table.headers,
      sample: table.rows.slice(0, 8),
      delimiter: table.delimiter,
      rowCount: parsed.rows.length,
      detectedType: parsed.detectedType,
      suggestions: {
        ...(identifier ? { identifier } : {}),
        ...(log2fc ? { log2fc } : {}),
        ...(padj ? { padj } : {}),
        ...(basemean ? { basemean } : {}),
      },
      duplicates: parsed.duplicates,
      invalidRows: parsed.invalidRows,
      numericWarnings: parsed.numericWarnings,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not parse the input." };
  }
}

export async function commitImportAction(projectId: string, formData: FormData) {
  const { project, session } = await requireProject(projectId);
  try {
    const { text, filename, buffer } = await readImportText(formData);
    const identifierColumn = String(formData.get("identifierColumn") ?? "");
    const log2fcColumn = String(formData.get("log2FoldChangeColumn") ?? "") || undefined;
    const padjColumn = String(formData.get("adjustedPValueColumn") ?? "") || undefined;
    const baseMeanColumn = String(formData.get("baseMeanColumn") ?? "") || undefined;
    const namespace = String(formData.get("namespace") ?? "symbol") as
      | "symbol"
      | "entrez"
      | "ensembl"
      | "uniprot";
    const datasetType = String(formData.get("datasetType") ?? "gene_list") as
      | "gene_list"
      | "deg_table";

    if (!identifierColumn) return { ok: false as const, error: "Choose an identifier column." };

    const parsed = parseGeneTable(normaliseListInput(text), {
      identifierColumn,
      ...(log2fcColumn ? { log2FoldChangeColumn: log2fcColumn } : {}),
      ...(padjColumn ? { adjustedPValueColumn: padjColumn } : {}),
      ...(baseMeanColumn ? { baseMeanColumn } : {}),
    });

    if (parsed.rows.length === 0) {
      return { ok: false as const, error: "No valid identifiers found after validation." };
    }
    if (parsed.rows.length > MAX_IDENTIFIERS) {
      return {
        ok: false as const,
        error: `This prototype accepts up to ${MAX_IDENTIFIERS} identifiers per import. Split the list into smaller batches.`,
      };
    }

    const artifact = await saveArtifact(project.id, filename, buffer);
    const asset = one(await db
      .insert(dataAssets)
      .values({
        projectId: project.id,
        assetType: datasetType,
        filename: artifact.filename,
        storageKey: artifact.key,
        sha256: artifact.sha256,
        sizeBytes: artifact.bytes,
        mimeType: "text/plain",
        sourceUri: String(formData.get("sourceUri") ?? "") || null,
        sourceVersion: String(formData.get("sourceVersion") ?? "") || null,
        retrievalDate: new Date(),
        schemaJson: {
          identifierColumn,
          log2fcColumn,
          padjColumn,
          namespace,
          delimiter: parsed.detectedType,
        },
        previewJson: {
          rows: parsed.rows.length,
          columns: parsed.headers,
          sample: parsed.rows.slice(0, 8).map((row) => [row.identifier]),
        },
      })
      .returning());

    const run = one(await db
      .insert(analysisRuns)
      .values({
        projectId: project.id,
        runType: "mapping",
        status: "running",
        inputHash: artifact.sha256,
        configJson: {
          namespace,
          datasetType,
          identifierColumn,
          log2fcColumn,
          padjColumn,
          assetId: asset.id,
        },
        startedAt: new Date(),
      })
      .returning());

    try {
      const identifiers = [...new Set(parsed.rows.map((row) => row.identifier))].slice(
        0,
        MAX_MAPPING_REQUESTS
      );
      const mapping = await mapGenes(identifiers, {
        namespace,
        taxid: project.organismTaxid,
      });
      const byInput = new Map(parsed.rows.map((row) => [row.identifier.toLowerCase(), row]));
      const rows = mapping.rows.map((row) => {
        const source = byInput.get(row.input.toLowerCase());
        return {
          projectId: project.id,
          assetId: asset.id,
          inputIdentifier: row.input,
          namespace,
          normalizedSymbol: row.symbol,
          entrezId: row.entrezId,
          ensemblId: row.ensemblId,
          uniprotId: row.uniprotId,
          mappingStatus: row.status,
          source: row.source,
          sourceVersion: row.sourceVersion,
          note: row.note,
          log2FoldChange: source?.log2FoldChange ?? null,
          adjustedPValue: source?.adjustedPValue ?? null,
          baseMean: source?.baseMean ?? null,
        };
      });
      if (rows.length > 0) await db.insert(geneMappings).values(rows);

      const accepted = rows.filter((row) => row.mappingStatus === "accepted").length;
      const ambiguous = rows.filter((row) => row.mappingStatus === "ambiguous").length;
      const unmapped = rows.filter((row) => row.mappingStatus === "unmapped").length;

      await db
        .update(analysisRuns)
        .set({
          status: "succeeded",
          finishedAt: new Date(),
          toolVersionsJson: { mygene: "live", node: process.version },
          provenanceJson: [mapping.provenance],
          summaryJson: { accepted, ambiguous, unmapped, submitted: identifiers.length },
        })
        .where(eq(analysisRuns.id, run.id));

      await recordAudit({
        actorId: session.user.id,
        projectId: project.id,
        action: "data.imported",
        objectType: "data_asset",
        objectId: asset.id,
        metadata: { filename: artifact.filename, rows: parsed.rows.length, accepted, ambiguous },
      });

      revalidatePath(`/projects/${project.id}`);
      revalidatePath(`/projects/${project.id}/data`);
      revalidatePath(`/projects/${project.id}/evidence`);
      return { ok: true as const, assetId: asset.id, runId: run.id, accepted, ambiguous, unmapped };
    } catch (error) {
      await db
        .update(analysisRuns)
        .set({
          status: "failed",
          finishedAt: new Date(),
          errorJson: {
            message: "Identifier mapping failed",
            detail: error instanceof Error ? error.message : String(error),
          },
        })
        .where(eq(analysisRuns.id, run.id));
      return {
        ok: false as const,
        error:
          error instanceof Error
            ? `The file was saved, but identifier mapping failed: ${error.message}`
            : "Identifier mapping failed.",
        assetId: asset.id,
      };
    }
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Import failed." };
  }
}

export async function updateMappingDecisionAction(
  projectId: string,
  mappingId: string,
  decision: "accepted" | "excluded" | "ambiguous",
  note?: string
) {
  const { project, session } = await requireProject(projectId);
  const [row] = await db
    .select()
    .from(geneMappings)
    .where(and(eq(geneMappings.id, mappingId), eq(geneMappings.projectId, project.id)))
    .limit(1);
  if (!row) return { ok: false as const, error: "Mapping not found." };

  await db
    .update(geneMappings)
    .set({
      mappingStatus: decision,
      reviewerDecision: decision,
      reviewedAt: new Date(),
      note: note?.trim() || row.note,
    })
    .where(eq(geneMappings.id, mappingId));

  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: "mapping.reviewed",
    objectType: "gene_mapping",
    objectId: mappingId,
    metadata: { decision, note },
  });

  revalidatePath(`/projects/${project.id}/data`);
  return { ok: true as const };
}

async function acceptedGenes(projectId: string) {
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
  if (!asset) return { asset: null, genes: [], mappings: [] as (typeof geneMappings.$inferSelect)[] };

  const mappings = await db
    .select()
    .from(geneMappings)
    .where(and(eq(geneMappings.projectId, projectId), eq(geneMappings.assetId, asset.id)));

  const genes = [
    ...new Set(
      mappings
        .filter((row) => row.mappingStatus === "accepted" && row.normalizedSymbol)
        .map((row) => row.normalizedSymbol as string)
    ),
  ];
  return { asset, genes, mappings };
}

export async function runNetworkAction(projectId: string, formData: FormData) {
  const { project, session } = await requireProject(projectId);
  const { genes } = await acceptedGenes(project.id);
  if (genes.length === 0) {
    return { ok: false as const, error: "No accepted mappings. Review the mapping table first." };
  }
  const requiredScore = Number(formData.get("requiredScore") ?? 400);

  const run = one(await db
    .insert(analysisRuns)
    .values({
      projectId: project.id,
      runType: "network",
      status: "running",
      inputHash: String(genes.slice().sort().join("|")),
      configJson: { requiredScore, species: project.organismTaxid, networkType: "functional" },
      startedAt: new Date(),
    })
    .returning());

  try {
    const result = await withTimeout(
      fetchStringNetwork(genes, {
        taxid: project.organismTaxid,
        requiredScore,
      }),
      35_000,
      "STRING did not respond within 35 seconds."
    );
    const { nodes, edges } = result.data;
    if (nodes.length) {
      await db.insert(networkNodes).values(
        nodes.map((node) => ({
          runId: run.id,
          nodeId: node.id,
          preferredName: node.name,
          isInput: node.isInput,
        }))
      );
    }
    if (edges.length) {
      await db.insert(networkEdges).values(
        edges.map((edge) => ({
          runId: run.id,
          sourceNode: edge.source,
          targetNode: edge.target,
          score: edge.score,
          evidenceJson: edge.evidence,
        }))
      );
    }
    await db
      .update(analysisRuns)
      .set({
        status: "succeeded",
        finishedAt: new Date(),
        toolVersionsJson: { string: result.data.version ?? "unknown" },
        provenanceJson: [result.provenance],
        summaryJson: { nodes: nodes.length, edges: edges.length, requiredScore, inputGenes: genes.length },
      })
      .where(eq(analysisRuns.id, run.id));

    await recordAudit({
      actorId: session.user.id,
      projectId: project.id,
      action: "network.completed",
      objectType: "analysis_run",
      objectId: run.id,
      metadata: { edges: edges.length },
    });

    revalidatePath(`/projects/${project.id}/evidence`);
    revalidatePath(`/projects/${project.id}`);
    return { ok: true as const, nodes: nodes.length, edges: edges.length, version: result.data.version };
  } catch (error) {
    await db
      .update(analysisRuns)
      .set({
        status: "failed",
        finishedAt: new Date(),
        errorJson: { message: "STRING request failed", detail: error instanceof Error ? error.message : String(error) },
      })
      .where(eq(analysisRuns.id, run.id));
    return { ok: false as const, error: error instanceof Error ? error.message : "STRING request failed." };
  }
}

export async function runPathwayAction(projectId: string) {
  const { project, session } = await requireProject(projectId);
  const { genes } = await acceptedGenes(project.id);
  if (genes.length === 0) {
    return { ok: false as const, error: "No accepted mappings. Review the mapping table first." };
  }

  const run = one(await db
    .insert(analysisRuns)
    .values({
      projectId: project.id,
      runType: "pathway",
      status: "running",
      inputHash: String(genes.slice().sort().join("|")),
      configJson: { method: "over-representation", species: project.organismTaxid, pageSize: 50 },
      startedAt: new Date(),
    })
    .returning());

  try {
    const result = await withTimeout(
      fetchReactomeEnrichment(genes, { taxid: project.organismTaxid, pageSize: 50 }),
      70_000,
      "Reactome did not respond within 70 seconds."
    );
    if (result.data.pathways.length) {
      await db.insert(pathwayResults).values(
        result.data.pathways.map((pathway) => ({
          runId: run.id,
          pathwayId: pathway.stId,
          name: pathway.name,
          pValue: pathway.pValue,
          adjustedPValue: pathway.fdr,
          hitCount: pathway.hitCount,
          found: pathway.found,
          hitGenesJson: pathway.hitGenes,
          sourceUrl: pathway.sourceUrl,
          provenanceJson: result.provenance,
        }))
      );
    }
    await db
      .update(analysisRuns)
      .set({
        status: "succeeded",
        finishedAt: new Date(),
        toolVersionsJson: { reactome: result.data.release ?? "current release" },
        provenanceJson: [result.provenance],
        summaryJson: {
          pathwaysFound: result.data.pathwaysFound,
          stored: result.data.pathways.length,
          notFound: result.data.notFound,
        },
      })
      .where(eq(analysisRuns.id, run.id));

    await recordAudit({
      actorId: session.user.id,
      projectId: project.id,
      action: "pathway.completed",
      objectType: "analysis_run",
      objectId: run.id,
      metadata: { pathways: result.data.pathways.length },
    });

    revalidatePath(`/projects/${project.id}/evidence`);
    revalidatePath(`/projects/${project.id}`);
    return { ok: true as const, pathways: result.data.pathways.length };
  } catch (error) {
    await db
      .update(analysisRuns)
      .set({
        status: "failed",
        finishedAt: new Date(),
        errorJson: { message: "Reactome request failed", detail: error instanceof Error ? error.message : String(error) },
      })
      .where(eq(analysisRuns.id, run.id));
    return { ok: false as const, error: error instanceof Error ? error.message : "Reactome request failed." };
  }
}

export async function runLiteratureAction(projectId: string) {
  const { project, session } = await requireProject(projectId);
  const { genes } = await acceptedGenes(project.id);
  if (genes.length === 0) {
    return { ok: false as const, error: "No accepted mappings. Review the mapping table first." };
  }

  const run = one(await db
    .insert(analysisRuns)
    .values({
      projectId: project.id,
      runType: "literature",
      status: "running",
      inputHash: String(genes.slice().sort().join("|")),
      configJson: {
        source: "Europe PMC",
        queryTemplate: '"GENE" AND (docking OR inhibitor OR "drug target" OR structure)',
      },
      startedAt: new Date(),
    })
    .returning());

  try {
    const result = await withTimeout(
      countLiterature(genes, { maxGenes: 24 }),
      25_000,
      "Europe PMC did not respond within 25 seconds; literature evidence was omitted."
    );
    if (result.counts.length) {
      await db.insert(literatureCounts).values(
        result.counts.map((row) => ({
          runId: run.id,
          gene: row.gene,
          hitCount: row.hitCount,
          query: row.query,
          retrievedAt: new Date(row.retrievedAt),
        }))
      );
    }
    await db
      .update(analysisRuns)
      .set({
        status: "succeeded",
        finishedAt: new Date(),
        toolVersionsJson: { europepmc: "REST" },
        provenanceJson: [result.provenance],
        summaryJson: { genes: result.counts.length },
      })
      .where(eq(analysisRuns.id, run.id));

    await recordAudit({
      actorId: session.user.id,
      projectId: project.id,
      action: "literature.completed",
      objectType: "analysis_run",
      objectId: run.id,
      metadata: { genes: result.counts.length },
    });
    revalidatePath(`/projects/${project.id}/evidence`);
    return { ok: true as const, genes: result.counts.length };
  } catch (error) {
    await db
      .update(analysisRuns)
      .set({
        status: "failed",
        finishedAt: new Date(),
        errorJson: { message: "Europe PMC request failed", detail: error instanceof Error ? error.message : String(error) },
      })
      .where(eq(analysisRuns.id, run.id));
    return { ok: false as const, error: error instanceof Error ? error.message : "Europe PMC request failed." };
  }
}

async function latestRunId(projectId: string, runType: "network" | "pathway" | "literature") {
  const [run] = await db
    .select({ id: analysisRuns.id })
    .from(analysisRuns)
    .where(
      and(
        eq(analysisRuns.projectId, projectId),
        eq(analysisRuns.runType, runType),
        eq(analysisRuns.status, "succeeded")
      )
    )
    .orderBy(desc(analysisRuns.createdAt))
    .limit(1);
  return run?.id ?? null;
}

export async function computeRankingAction(projectId: string) {
  const { project, session } = await requireProject(projectId);
  const { asset, genes, mappings } = await acceptedGenes(project.id);
  if (!asset || genes.length === 0) {
    return { ok: false as const, error: "Import and review identifiers before ranking." };
  }

  const [networkRunId, pathwayRunId, literatureRunId] = await Promise.all([
    latestRunId(project.id, "network"),
    latestRunId(project.id, "pathway"),
    latestRunId(project.id, "literature"),
  ]);

  const expression = new Map<string, DegRow>();
  for (const row of mappings) {
    if (
      row.normalizedSymbol &&
      row.log2FoldChange !== null &&
      row.adjustedPValue !== null &&
      row.adjustedPValue !== undefined
    ) {
      expression.set(row.normalizedSymbol, {
        identifier: row.normalizedSymbol,
        log2FoldChange: row.log2FoldChange,
        adjustedPValue: row.adjustedPValue,
      });
    }
  }

  const pathwayHits = new Map<string, { bestFdr: number; pathwayCount: number }>();
  if (pathwayRunId) {
    const rows = await db.select().from(pathwayResults).where(eq(pathwayResults.runId, pathwayRunId));
    for (const row of rows) {
      for (const gene of row.hitGenesJson ?? []) {
        if (!genes.includes(gene)) continue;
        const current = pathwayHits.get(gene);
        if (!current) pathwayHits.set(gene, { bestFdr: row.adjustedPValue, pathwayCount: 1 });
        else {
          current.bestFdr = Math.min(current.bestFdr, row.adjustedPValue);
          current.pathwayCount += 1;
        }
      }
    }
  }

  const network = new Map<string, { degree: number; weightedDegree: number; maxWeightedDegree: number }>();
  if (networkRunId) {
    const edges = await db.select().from(networkEdges).where(eq(networkEdges.runId, networkRunId));
    const degree = new Map<string, number>();
    const weighted = new Map<string, number>();
    let maxWeighted = 0;
    for (const edge of edges) {
      for (const gene of [edge.sourceNode, edge.targetNode]) {
        if (!genes.includes(gene)) continue;
        degree.set(gene, (degree.get(gene) ?? 0) + 1);
        weighted.set(gene, (weighted.get(gene) ?? 0) + edge.score);
        maxWeighted = Math.max(maxWeighted, weighted.get(gene) ?? 0);
      }
    }
    for (const [gene, value] of degree) {
      network.set(gene, {
        degree: value,
        weightedDegree: weighted.get(gene) ?? 0,
        maxWeightedDegree: maxWeighted,
      });
    }
  }

  const literature = new Map<string, { hitCount: number; maxHitCount: number }>();
  if (literatureRunId) {
    const rows = await db.select().from(literatureCounts).where(eq(literatureCounts.runId, literatureRunId));
    const max = Math.max(1, ...rows.map((row) => row.hitCount));
    for (const row of rows) {
      literature.set(row.gene, { hitCount: row.hitCount, maxHitCount: max });
    }
  }

  const expressionMap = new Map(
    [...expression.entries()].map(([gene, row]) => [
      gene,
      { log2FoldChange: row.log2FoldChange ?? 0, adjustedPValue: row.adjustedPValue ?? 1 },
    ])
  );

  const ranked = scoreTargets({
    genes,
    ...(expressionMap.size ? { expression: expressionMap } : {}),
    ...(pathwayHits.size ? { pathwayHits } : {}),
    ...(network.size ? { network } : {}),
    ...(literature.size ? { literature } : {}),
  });

  const run = one(await db
    .insert(analysisRuns)
    .values({
      projectId: project.id,
      runType: "ranking",
      status: "succeeded",
      inputHash: asset.sha256,
      configJson: {
        scoring: DEFAULT_SCORING,
        componentsAvailable: [
          ...(expressionMap.size ? ["expression"] : []),
          ...(pathwayHits.size ? ["pathway"] : []),
          ...(network.size ? ["network"] : []),
          ...(literature.size ? ["literature"] : []),
        ],
        sourceRuns: { networkRunId, pathwayRunId, literatureRunId },
      },
      toolVersionsJson: { rubric: DEFAULT_SCORING.version },
      startedAt: new Date(),
      finishedAt: new Date(),
      summaryJson: {
        targets: ranked.length,
        topTarget: ranked[0]?.gene,
        coverage: ranked[0]?.evidenceCoverage,
      },
    })
    .returning());

  if (ranked.length) {
    await db.insert(targetRankings).values(
      ranked.map((target) => ({
        runId: run.id,
        geneSymbol: target.gene,
        entrezId: mappings.find((row) => row.normalizedSymbol === target.gene)?.entrezId,
        componentScoresJson: target.componentScores,
        totalScore: target.totalScore,
        evidenceCoverage: target.evidenceCoverage,
        rank: target.rank,
        warningsJson: target.warnings,
        sensitivityJson: target.sensitivity,
      }))
    );
  }

  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: "ranking.completed",
    objectType: "analysis_run",
    objectId: run.id,
    metadata: { targets: ranked.length },
  });

  revalidatePath(`/projects/${project.id}/evidence`);
  revalidatePath(`/projects/${project.id}`);
  return { ok: true as const, targets: ranked.length, top: ranked.slice(0, 3) };
}

export async function runEvidenceAction(projectId: string) {
  const [network, pathway, literature] = await Promise.all([
    runNetworkAction(projectId, new FormData()),
    runPathwayAction(projectId),
    runLiteratureAction(projectId),
  ]);
  const ranking = await computeRankingAction(projectId);

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/evidence`);
  return {
    ok: network.ok || pathway.ok || literature.ok,
    network,
    pathway,
    literature,
    ranking,
  };
}


