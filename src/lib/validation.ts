import { z } from "zod";
import { ORGANISMS } from "@/lib/domain/types";

export const projectInputSchema = z.object({
  name: z.string().trim().min(3, "Give the project a name of at least 3 characters").max(120),
  researchQuestion: z
    .string()
    .trim()
    .min(10, "Describe the research question in at least 10 characters")
    .max(600),
  organismTaxid: z.coerce
    .number()
    .int()
    .refine((value) => value in ORGANISMS, "Choose a supported organism"),
});

export const importInputSchema = z.object({
  mode: z.enum(["paste", "upload"]).default("paste"),
  text: z.string().trim().min(1, "Add at least one identifier").max(2_000_000),
  datasetType: z.enum(["gene_list", "deg_table"]).default("gene_list"),
  identifierColumn: z.string().trim().min(1).default("gene"),
  log2FoldChangeColumn: z.string().trim().optional(),
  adjustedPValueColumn: z.string().trim().optional(),
});

export const mappingDecisionSchema = z.object({
  mappingId: z.string().uuid(),
  decision: z.enum(["accepted", "excluded", "ambiguous"]),
  note: z.string().trim().max(300).optional(),
});

export const networkConfigSchema = z.object({
  requiredScore: z.coerce.number().int().min(150).max(900).default(400),
});

export const dockingConfigSchema = z.object({
  structureId: z.string().uuid(),
  compoundIds: z.array(z.string().uuid()).min(1, "Select at least one compound").max(12),
  boxSource: z.enum(["co_crystal", "manual"]).default("co_crystal"),
  centerX: z.coerce.number().default(0),
  centerY: z.coerce.number().default(0),
  centerZ: z.coerce.number().default(0),
  sizeX: z.coerce.number().min(10).max(40).default(22),
  sizeY: z.coerce.number().min(10).max(40).default(22),
  sizeZ: z.coerce.number().min(10).max(40).default(22),
  exhaustiveness: z.coerce.number().int().min(1).max(32).default(8),
  numModes: z.coerce.number().int().min(1).max(20).default(9),
  energyRange: z.coerce.number().min(1).max(10).default(4),
  seed: z.coerce.number().int().min(0).max(2_147_483_647).default(42),
  cpu: z.coerce.number().int().min(1).max(32).default(4),
});

export const compoundSearchSchema = z.object({
  query: z.string().trim().min(1, "Enter a name, CID, SMILES or InChIKey").max(300),
  queryType: z.enum(["name", "cid", "smiles", "inchikey"]).default("name"),
});

export type ProjectInput = z.infer<typeof projectInputSchema>;
export type DockingConfigInput = z.infer<typeof dockingConfigSchema>;
