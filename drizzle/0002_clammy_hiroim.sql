CREATE TYPE "public"."asset_type" AS ENUM('gene_list', 'deg_table', 'structure', 'ligand_list', 'report');--> statement-breakpoint
CREATE TYPE "public"."compound_source" AS ENUM('pubchem', 'upload');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('queued', 'running', 'succeeded', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."mapping_status" AS ENUM('accepted', 'ambiguous', 'unmapped', 'excluded');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('queued', 'running', 'succeeded', 'failed', 'cancelled', 'partial');--> statement-breakpoint
CREATE TYPE "public"."run_type" AS ENUM('mapping', 'network', 'pathway', 'literature', 'ranking', 'structure_fetch', 'docking', 'report');--> statement-breakpoint
CREATE TYPE "public"."structure_source" AS ENUM('rcsb', 'upload', 'alphafold');--> statement-breakpoint
CREATE TABLE "analysis_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"run_type" "run_type" NOT NULL,
	"status" "run_status" DEFAULT 'queued' NOT NULL,
	"config_json" jsonb,
	"tool_versions_json" jsonb,
	"input_hash" text,
	"provenance_json" jsonb,
	"summary_json" jsonb,
	"error_json" jsonb,
	"parent_run_id" uuid,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text,
	"project_id" uuid,
	"action" text NOT NULL,
	"object_type" text,
	"object_id" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"source" "compound_source" DEFAULT 'pubchem' NOT NULL,
	"source_id" text,
	"name" text NOT NULL,
	"inchikey" text,
	"isomeric_smiles" text,
	"formula" text,
	"molecular_weight" double precision,
	"properties_json" jsonb,
	"is_control" boolean DEFAULT false NOT NULL,
	"control_type" text,
	"note" text,
	"duplicate_of" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"asset_type" "asset_type" NOT NULL,
	"filename" text NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"mime_type" text NOT NULL,
	"source_uri" text,
	"source_version" text,
	"retrieval_date" timestamp with time zone,
	"schema_json" jsonb,
	"preview_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "docking_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"structure_id" uuid NOT NULL,
	"status" "run_status" DEFAULT 'queued' NOT NULL,
	"engine" text DEFAULT 'AutoDock Vina' NOT NULL,
	"engine_version" text,
	"parameters_json" jsonb,
	"box_json" jsonb,
	"seed" integer,
	"compound_count" integer DEFAULT 0 NOT NULL,
	"warning_json" jsonb,
	"error_json" jsonb,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "docking_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"compound_id" uuid NOT NULL,
	"pose_index" integer NOT NULL,
	"affinity" double precision NOT NULL,
	"rmsd_lower_bound" double precision,
	"rmsd_upper_bound" double precision,
	"pose_storage_key" text,
	"interactions_json" jsonb,
	"modes_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gene_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"asset_id" uuid,
	"input_identifier" text NOT NULL,
	"namespace" text NOT NULL,
	"normalized_symbol" text,
	"entrez_id" text,
	"ensembl_id" text,
	"uniprot_id" text,
	"mapping_status" "mapping_status" NOT NULL,
	"source" text NOT NULL,
	"source_version" text,
	"confidence" double precision,
	"note" text,
	"reviewer_decision" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"message" text,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid,
	"type" "run_type" NOT NULL,
	"status" "job_status" DEFAULT 'queued' NOT NULL,
	"idempotency_key" text NOT NULL,
	"payload_json" jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 2 NOT NULL,
	"worker_id" text,
	"heartbeat_at" timestamp with time zone,
	"scheduled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"error_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "network_edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"source_node" text NOT NULL,
	"target_node" text NOT NULL,
	"score" double precision NOT NULL,
	"evidence_json" jsonb
);
--> statement-breakpoint
CREATE TABLE "network_nodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"preferred_name" text NOT NULL,
	"is_input" boolean DEFAULT false NOT NULL,
	"attributes_json" jsonb
);
--> statement-breakpoint
CREATE TABLE "pathway_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"pathway_id" text NOT NULL,
	"name" text NOT NULL,
	"p_value" double precision NOT NULL,
	"adjusted_p_value" double precision NOT NULL,
	"hit_count" integer NOT NULL,
	"found" integer NOT NULL,
	"hit_genes_json" jsonb,
	"source_url" text,
	"provenance_json" jsonb
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"research_question" text NOT NULL,
	"organism_taxid" integer DEFAULT 9606 NOT NULL,
	"organism_name" text DEFAULT 'Homo sapiens' NOT NULL,
	"status" "project_status" DEFAULT 'active' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"disclaimer_acknowledged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "protein_structures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"pdb_id" text,
	"title" text,
	"method" text,
	"resolution" double precision,
	"organism" text,
	"entity_id" text,
	"chain_id" text,
	"ligand_codes_json" jsonb,
	"source" "structure_source" DEFAULT 'rcsb' NOT NULL,
	"source_url" text,
	"retrieval_date" timestamp with time zone,
	"storage_key" text,
	"sha256" text,
	"prep_json" jsonb,
	"warnings_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"endpoint" text NOT NULL,
	"cache_key" text NOT NULL,
	"payload_json" jsonb NOT NULL,
	"version" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "provider_cache_cache_key_unique" UNIQUE("cache_key")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"run_id" uuid,
	"format" text DEFAULT 'html' NOT NULL,
	"storage_key" text,
	"manifest_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "run_inputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"asset_id" uuid,
	"input_hash" text,
	"role" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scoring_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"weights_json" jsonb NOT NULL,
	"config_json" jsonb,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "target_rankings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"gene_symbol" text NOT NULL,
	"entrez_id" text,
	"component_scores_json" jsonb,
	"total_score" double precision NOT NULL,
	"evidence_coverage" double precision NOT NULL,
	"rank" integer NOT NULL,
	"warnings_json" jsonb,
	"sensitivity_json" jsonb,
	"decision" text,
	"decision_note" text
);
--> statement-breakpoint
ALTER TABLE "analysis_runs" ADD CONSTRAINT "analysis_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compounds" ADD CONSTRAINT "compounds_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_assets" ADD CONSTRAINT "data_assets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "docking_jobs" ADD CONSTRAINT "docking_jobs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "docking_jobs" ADD CONSTRAINT "docking_jobs_structure_id_protein_structures_id_fk" FOREIGN KEY ("structure_id") REFERENCES "public"."protein_structures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "docking_results" ADD CONSTRAINT "docking_results_job_id_docking_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."docking_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "docking_results" ADD CONSTRAINT "docking_results_compound_id_compounds_id_fk" FOREIGN KEY ("compound_id") REFERENCES "public"."compounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gene_mappings" ADD CONSTRAINT "gene_mappings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gene_mappings" ADD CONSTRAINT "gene_mappings_asset_id_data_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."data_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_events" ADD CONSTRAINT "job_events_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_edges" ADD CONSTRAINT "network_edges_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pathway_results" ADD CONSTRAINT "pathway_results_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protein_structures" ADD CONSTRAINT "protein_structures_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_inputs" ADD CONSTRAINT "run_inputs_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_inputs" ADD CONSTRAINT "run_inputs_asset_id_data_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."data_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "target_rankings" ADD CONSTRAINT "target_rankings_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "analysis_runs_project_idx" ON "analysis_runs" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "analysis_runs_type_idx" ON "analysis_runs" USING btree ("run_type");--> statement-breakpoint
CREATE INDEX "audit_events_project_idx" ON "audit_events" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "audit_events_created_idx" ON "audit_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "compounds_project_idx" ON "compounds" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "compounds_inchikey_idx" ON "compounds" USING btree ("inchikey");--> statement-breakpoint
CREATE INDEX "data_assets_project_idx" ON "data_assets" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "data_assets_sha_idx" ON "data_assets" USING btree ("sha256");--> statement-breakpoint
CREATE INDEX "docking_jobs_project_idx" ON "docking_jobs" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "docking_jobs_status_idx" ON "docking_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "docking_results_job_idx" ON "docking_results" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "docking_results_compound_idx" ON "docking_results" USING btree ("compound_id");--> statement-breakpoint
CREATE INDEX "gene_mappings_project_idx" ON "gene_mappings" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "gene_mappings_asset_idx" ON "gene_mappings" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "gene_mappings_symbol_idx" ON "gene_mappings" USING btree ("normalized_symbol");--> statement-breakpoint
CREATE INDEX "job_events_job_idx" ON "job_events" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "jobs_status_idx" ON "jobs" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "jobs_project_idx" ON "jobs" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "network_edges_run_idx" ON "network_edges" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "network_nodes_run_idx" ON "network_nodes" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "pathway_results_run_idx" ON "pathway_results" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "projects_owner_idx" ON "projects" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "projects_status_idx" ON "projects" USING btree ("status");--> statement-breakpoint
CREATE INDEX "protein_structures_project_idx" ON "protein_structures" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "provider_cache_provider_idx" ON "provider_cache" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "provider_cache_expiry_idx" ON "provider_cache" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "reports_project_idx" ON "reports" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "run_inputs_run_idx" ON "run_inputs" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "target_rankings_run_idx" ON "target_rankings" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "target_rankings_gene_idx" ON "target_rankings" USING btree ("gene_symbol");