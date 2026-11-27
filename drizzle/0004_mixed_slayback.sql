ALTER TABLE "gene_mappings" ADD COLUMN "log2_fold_change" double precision;--> statement-breakpoint
ALTER TABLE "gene_mappings" ADD COLUMN "adjusted_p_value" double precision;--> statement-breakpoint
ALTER TABLE "gene_mappings" ADD COLUMN "base_mean" double precision;