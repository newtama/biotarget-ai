CREATE TABLE "literature_counts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"gene" text NOT NULL,
	"hit_count" integer NOT NULL,
	"query" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "literature_counts" ADD CONSTRAINT "literature_counts_run_id_analysis_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."analysis_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "literature_counts_run_idx" ON "literature_counts" USING btree ("run_id");