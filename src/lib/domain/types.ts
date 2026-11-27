/**
 * Shared domain vocabulary for BioTarget AI.
 *
 * Four evidence kinds are first-class throughout the UI and the report:
 *   observed  — returned by an external source (PDB, PubChem, STRING, ...)
 *   computed  — produced by our pipeline (mapping, enrichment, ranking)
 *   predicted — a model/scoring output (docking pose, Vina score)
 *   ai        — generated narrative, never a source of fact
 */

export const ORGANISMS = {
  9606: "Homo sapiens",
  10090: "Mus musculus",
  10116: "Rattus norvegicus",
  559292: "Saccharomyces cerevisiae",
  7227: "Drosophila melanogaster",
  6239: "Caenorhabditis elegans",
} as const;

export type OrganismTaxId = keyof typeof ORGANISMS;

export type ProjectStatus = "active" | "archived";
export type AssetType = "gene_list" | "deg_table" | "structure" | "ligand_list" | "report";
export type MappingStatus = "accepted" | "ambiguous" | "unmapped" | "excluded";
export type RunType =
  | "mapping"
  | "network"
  | "pathway"
  | "literature"
  | "ranking"
  | "structure_fetch"
  | "docking"
  | "report";
export type RunStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "partial";export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export const RUN_LABELS: Record<RunType, string> = {
  mapping: "Identifier mapping",
  network: "STRING network",
  pathway: "Reactome enrichment",
  literature: "Europe PMC evidence",
  ranking: "Target ranking",
  structure_fetch: "Structure retrieval",
  docking: "Molecular docking",
  report: "Report export",
};

export const JOB_LABELS: Record<RunType, string> = {
  ...RUN_LABELS,
  structure_fetch: "Structure preparation",
};
export type EvidenceKind = "observed" | "computed" | "predicted" | "ai";
export type StructureSource = "rcsb" | "upload" | "alphafold";
export type CompoundSource = "pubchem" | "upload";

export interface ScoreWeights {
  expression: number;
  pathway: number;
  network: number;
  literature: number;
}

export interface ComponentScores {
  expression?: number;
  pathway?: number;
  network?: number;
  literature?: number;
}

export interface ScoringConfig {
  version: string;
  name: string;
  weights: ScoreWeights;
  description: string;
}

export const DEFAULT_SCORING: ScoringConfig = {
  version: "rubric-1.0.0",
  name: "Transparent evidence rubric v1",
  weights: { expression: 0.35, pathway: 0.25, network: 0.2, literature: 0.2 },
  description:
    "Weighted evidence composite. Weights renormalise over available components and are never a probability of target validity.",
};

export interface TargetWarning {
  code: string;
  severity: "info" | "caution" | "risk";
  message: string;
}

export interface Provenance {
  provider: string;
  version?: string;
  retrievedAt: string;
  sourceUrl?: string;
  query?: Record<string, unknown>;
}

export interface MappingRow {
  inputIdentifier: string;
  namespace: string;
  normalizedSymbol?: string;
  entrezId?: string;
  ensemblId?: string;
  uniprotId?: string;
  status: MappingStatus;
  source: string;
  sourceVersion?: string;
  note?: string;
}

export interface DegRow {
  identifier: string;
  log2FoldChange?: number;
  adjustedPValue?: number;
  baseMean?: number;
}

export interface NetworkSummary {
  nodes: number;
  edges: number;
  threshold: number;
  inputGenes: string[];
  provider: string;
  version?: string;
}

export interface PathwayHit {
  stId: string;
  name: string;
  pValue: number;
  fdr: number;
  hitCount: number;
  found: number;
  hitGenes: string[];
  sourceUrl: string;
}

export interface DockingBox {
  center: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  source:
    | { type: "co_crystal_ligand"; residue: string; chain: string; atomCount: number }
    | { type: "manual"; note?: string };
}

export interface DockingMode {
  mode: number;
  affinityKcalMol: number;
  rmsdLowerBound: number;
  rmsdUpperBound: number;
}

export interface InteractionAnnotation {
  residue: string;
  chain: string;
  type: "hydrophobic" | "hydrogen_bond" | "pi_stacking" | "salt_bridge" | "polar_contact";
  distanceAngstrom: number;
  ligandAtom: string;
  proteinAtom: string;
}

export interface ReportManifest {
  schemaVersion: string;
  generatedAt: string;
  project: { id: string; name: string; organism: string };
  runs: Array<{
    id: string;
    type: RunType;
    status: RunStatus;
    inputHash?: string;
    config?: unknown;
    toolVersions?: unknown;
    startedAt?: string;
    finishedAt?: string;
  }>;
  assets: Array<{ id: string; filename: string; sha256: string; bytes: number; sourceUri?: string }>;
  providerVersions: Record<string, string>;
  scoring: ScoringConfig;
  environment: { app: string; node: string; platform: string };
}
