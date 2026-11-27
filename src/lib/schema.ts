import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  ComponentScores,
  DegRow,
  DockingBox,
  DockingMode,
  InteractionAnnotation,
  MappingStatus,
  PathwayHit,
  Provenance,
  ReportManifest,
  ScoreWeights,
  ScoringConfig,
  TargetWarning,
} from "./domain/types";

// IMPORTANT! ID fields should ALWAYS use UUID types, EXCEPT the BetterAuth tables.

export const projectStatusEnum = pgEnum("project_status", ["active", "archived"]);
export const assetTypeEnum = pgEnum("asset_type", [
  "gene_list",
  "deg_table",
  "structure",
  "ligand_list",
  "report",
]);
export const mappingStatusEnum = pgEnum("mapping_status", [
  "accepted",
  "ambiguous",
  "unmapped",
  "excluded",
]);
export const runTypeEnum = pgEnum("run_type", [
  "mapping",
  "network",
  "pathway",
  "literature",
  "ranking",
  "structure_fetch",
  "docking",
  "report",
]);
export const runStatusEnum = pgEnum("run_status", [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
  "partial",
]);
export const jobStatusEnum = pgEnum("job_status", [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);
export const structureSourceEnum = pgEnum("structure_source", ["rcsb", "upload", "alphafold"]);
export const compoundSourceEnum = pgEnum("compound_source", ["pubchem", "upload"]);

/* ------------------------------------------------------------------ */
/* Better Auth tables (kept exactly as generated; text ids on purpose) */
/* ------------------------------------------------------------------ */

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("user_email_idx").on(table.email)]
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("session_user_id_idx").on(table.userId),
    index("session_token_idx").on(table.token),
  ]
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    index("account_provider_account_idx").on(table.providerId, table.accountId),
  ]
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

/* ------------------------------------------------------------------ */
/* Domain                                                              */
/* ------------------------------------------------------------------ */

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    researchQuestion: text("research_question").notNull(),
    organismTaxid: integer("organism_taxid").default(9606).notNull(),
    organismName: text("organism_name").default("Homo sapiens").notNull(),
    status: projectStatusEnum("status").default("active").notNull(),
    isDemo: boolean("is_demo").default(false).notNull(),
    disclaimerAcknowledged: boolean("disclaimer_acknowledged").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("projects_owner_idx").on(table.ownerId),
    index("projects_status_idx").on(table.status),
  ]
);

export const dataAssets = pgTable(
  "data_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    assetType: assetTypeEnum("asset_type").notNull(),
    filename: text("filename").notNull(),
    storageKey: text("storage_key").notNull(),
    sha256: text("sha256").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    mimeType: text("mime_type").notNull(),
    sourceUri: text("source_uri"),
    sourceVersion: text("source_version"),
    retrievalDate: timestamp("retrieval_date", { withTimezone: true }),
    schemaJson: jsonb("schema_json").$type<Record<string, unknown>>(),
    previewJson: jsonb("preview_json").$type<{ rows: number; columns: string[]; sample: string[][] }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("data_assets_project_idx").on(table.projectId),
    index("data_assets_sha_idx").on(table.sha256),
  ]
);

export const geneMappings = pgTable(
  "gene_mappings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id").references(() => dataAssets.id, { onDelete: "cascade" }),
    inputIdentifier: text("input_identifier").notNull(),
    namespace: text("namespace").notNull(),
    normalizedSymbol: text("normalized_symbol"),
    entrezId: text("entrez_id"),
    ensemblId: text("ensembl_id"),
    uniprotId: text("uniprot_id"),
    mappingStatus: mappingStatusEnum("mapping_status").notNull(),
    source: text("source").notNull(),
    sourceVersion: text("source_version"),
    confidence: doublePrecision("confidence"),
    log2FoldChange: doublePrecision("log2_fold_change"),
    adjustedPValue: doublePrecision("adjusted_p_value"),
    baseMean: doublePrecision("base_mean"),
    note: text("note"),
    reviewerDecision: text("reviewer_decision"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("gene_mappings_project_idx").on(table.projectId),
    index("gene_mappings_asset_idx").on(table.assetId),
    index("gene_mappings_symbol_idx").on(table.normalizedSymbol),
  ]
);

export const analysisRuns = pgTable(
  "analysis_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    runType: runTypeEnum("run_type").notNull(),
    status: runStatusEnum("status").default("queued").notNull(),
    configJson: jsonb("config_json").$type<Record<string, unknown>>(),
    toolVersionsJson: jsonb("tool_versions_json").$type<Record<string, string>>(),
    inputHash: text("input_hash"),
    provenanceJson: jsonb("provenance_json").$type<Provenance[]>(),
    summaryJson: jsonb("summary_json").$type<Record<string, unknown>>(),
    errorJson: jsonb("error_json").$type<{ message: string; detail?: string }>(),
    parentRunId: uuid("parent_run_id"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("analysis_runs_project_idx").on(table.projectId),
    index("analysis_runs_type_idx").on(table.runType),
  ]
);

export const runInputs = pgTable(
  "run_inputs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id").references(() => dataAssets.id, { onDelete: "set null" }),
    inputHash: text("input_hash"),
    role: text("role").notNull(),
  },
  (table) => [index("run_inputs_run_idx").on(table.runId)]
);

export const networkNodes = pgTable(
  "network_nodes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    nodeId: text("node_id").notNull(),
    preferredName: text("preferred_name").notNull(),
    isInput: boolean("is_input").default(false).notNull(),
    attributesJson: jsonb("attributes_json").$type<Record<string, unknown>>(),
  },
  (table) => [index("network_nodes_run_idx").on(table.runId)]
);

export const networkEdges = pgTable(
  "network_edges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    sourceNode: text("source_node").notNull(),
    targetNode: text("target_node").notNull(),
    score: doublePrecision("score").notNull(),
    evidenceJson: jsonb("evidence_json").$type<Record<string, number>>(),
  },
  (table) => [index("network_edges_run_idx").on(table.runId)]
);

export const pathwayResults = pgTable(
  "pathway_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    pathwayId: text("pathway_id").notNull(),
    name: text("name").notNull(),
    pValue: doublePrecision("p_value").notNull(),
    adjustedPValue: doublePrecision("adjusted_p_value").notNull(),
    hitCount: integer("hit_count").notNull(),
    found: integer("found").notNull(),
    hitGenesJson: jsonb("hit_genes_json").$type<string[]>(),
    sourceUrl: text("source_url"),
    provenanceJson: jsonb("provenance_json").$type<Provenance>(),
  },
  (table) => [index("pathway_results_run_idx").on(table.runId)]
);

export const literatureCounts = pgTable(
  "literature_counts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    gene: text("gene").notNull(),
    hitCount: integer("hit_count").notNull(),
    query: text("query").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("literature_counts_run_idx").on(table.runId)]
);

export const scoringProfiles = pgTable("scoring_profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  weightsJson: jsonb("weights_json").$type<ScoreWeights>().notNull(),
  configJson: jsonb("config_json").$type<ScoringConfig>(),
  isDefault: boolean("is_default").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const targetRankings = pgTable(
  "target_rankings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    geneSymbol: text("gene_symbol").notNull(),
    entrezId: text("entrez_id"),
    componentScoresJson: jsonb("component_scores_json").$type<ComponentScores>(),
    totalScore: doublePrecision("total_score").notNull(),
    evidenceCoverage: doublePrecision("evidence_coverage").notNull(),
    rank: integer("rank").notNull(),
    warningsJson: jsonb("warnings_json").$type<TargetWarning[]>(),
    sensitivityJson: jsonb("sensitivity_json").$type<Record<string, number>>(),
    decision: text("decision"),
    decisionNote: text("decision_note"),
  },
  (table) => [
    index("target_rankings_run_idx").on(table.runId),
    index("target_rankings_gene_idx").on(table.geneSymbol),
  ]
);

export const proteinStructures = pgTable(
  "protein_structures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    pdbId: text("pdb_id"),
    title: text("title"),
    method: text("method"),
    resolution: doublePrecision("resolution"),
    organism: text("organism"),
    entityId: text("entity_id"),
    chainId: text("chain_id"),
    ligandCodesJson: jsonb("ligand_codes_json").$type<string[]>(),
    source: structureSourceEnum("source").default("rcsb").notNull(),
    sourceUrl: text("source_url"),
    retrievalDate: timestamp("retrieval_date", { withTimezone: true }),
    storageKey: text("storage_key"),
    sha256: text("sha256"),
    prepJson: jsonb("prep_json").$type<Record<string, unknown>>(),
    warningsJson: jsonb("warnings_json").$type<string[]>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("protein_structures_project_idx").on(table.projectId)]
);

export const compounds = pgTable(
  "compounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: compoundSourceEnum("source").default("pubchem").notNull(),
    sourceId: text("source_id"),
    name: text("name").notNull(),
    inchikey: text("inchikey"),
    isomericSmiles: text("isomeric_smiles"),
    formula: text("formula"),
    molecularWeight: doublePrecision("molecular_weight"),
    propertiesJson: jsonb("properties_json").$type<Record<string, unknown>>(),
    isControl: boolean("is_control").default(false).notNull(),
    controlType: text("control_type"),
    note: text("note"),
    duplicateOf: uuid("duplicate_of"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("compounds_project_idx").on(table.projectId),
    index("compounds_inchikey_idx").on(table.inchikey),
  ]
);

export const dockingJobs = pgTable(
  "docking_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    structureId: uuid("structure_id")
      .notNull()
      .references(() => proteinStructures.id, { onDelete: "cascade" }),
    queueJobId: uuid("queue_job_id"),
    status: runStatusEnum("status").default("queued").notNull(),
    engine: text("engine").default("AutoDock Vina").notNull(),
    engineVersion: text("engine_version"),
    parametersJson: jsonb("parameters_json").$type<Record<string, unknown>>(),
    boxJson: jsonb("box_json").$type<DockingBox>(),
    seed: integer("seed"),
    compoundCount: integer("compound_count").default(0).notNull(),
    warningJson: jsonb("warning_json").$type<string[]>(),
    errorJson: jsonb("error_json").$type<{ message: string; detail?: string }>(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("docking_jobs_project_idx").on(table.projectId),
    index("docking_jobs_status_idx").on(table.status),
  ]
);

export const dockingResults = pgTable(
  "docking_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => dockingJobs.id, { onDelete: "cascade" }),
    compoundId: uuid("compound_id")
      .notNull()
      .references(() => compounds.id, { onDelete: "cascade" }),
    poseIndex: integer("pose_index").notNull(),
    affinity: doublePrecision("affinity").notNull(),
    rmsdLowerBound: doublePrecision("rmsd_lower_bound"),
    rmsdUpperBound: doublePrecision("rmsd_upper_bound"),
    poseStorageKey: text("pose_storage_key"),
    interactionsJson: jsonb("interactions_json").$type<InteractionAnnotation[]>(),
    modesJson: jsonb("modes_json").$type<DockingMode[]>(),
    referenceRmsd: doublePrecision("reference_rmsd"),
    rmsdMethod: text("rmsd_method"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("docking_results_job_idx").on(table.jobId),
    index("docking_results_compound_idx").on(table.compoundId),
  ]
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    runId: uuid("run_id").references(() => analysisRuns.id, { onDelete: "set null" }),
    format: text("format").default("html").notNull(),
    storageKey: text("storage_key"),
    manifestJson: jsonb("manifest_json").$type<ReportManifest>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("reports_project_idx").on(table.projectId)]
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: text("actor_id"),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    objectType: text("object_type"),
    objectId: text("object_id"),
    metadataJson: jsonb("metadata_json").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_events_project_idx").on(table.projectId),
    index("audit_events_created_idx").on(table.createdAt),
  ]
);

/* ------------------------------------------------------------------ */
/* Operations: durable job queue + provider cache                      */
/* ------------------------------------------------------------------ */

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    type: runTypeEnum("type").notNull(),
    status: jobStatusEnum("status").default("queued").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
    attempts: integer("attempts").default(0).notNull(),
    maxAttempts: integer("max_attempts").default(2).notNull(),
    workerId: text("worker_id"),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    errorJson: jsonb("error_json").$type<{ message: string; detail?: string }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("jobs_status_idx").on(table.status, table.scheduledAt),
    index("jobs_project_idx").on(table.projectId),
  ]
);

export const jobEvents = pgTable(
  "job_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    message: text("message"),
    metadataJson: jsonb("metadata_json").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("job_events_job_idx").on(table.jobId)]
);

export const providerCache = pgTable(
  "provider_cache",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    endpoint: text("endpoint").notNull(),
    cacheKey: text("cache_key").notNull().unique(),
    payloadJson: jsonb("payload_json").$type<unknown>().notNull(),
    version: text("version"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("provider_cache_provider_idx").on(table.provider),
    index("provider_cache_expiry_idx").on(table.expiresAt),
  ]
);

export type Project = typeof projects.$inferSelect;
export type DataAsset = typeof dataAssets.$inferSelect;
export type GeneMapping = typeof geneMappings.$inferSelect;
export type AnalysisRun = typeof analysisRuns.$inferSelect;
export type TargetRanking = typeof targetRankings.$inferSelect;
export type ProteinStructure = typeof proteinStructures.$inferSelect;
export type Compound = typeof compounds.$inferSelect;
export type DockingJob = typeof dockingJobs.$inferSelect;
export type DockingResult = typeof dockingResults.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type DegTableRow = DegRow;
export type MappingStatusType = MappingStatus;
export type PathwayHitType = PathwayHit;
