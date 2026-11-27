import type {
  MappingStatus,
  PathwayHit,
  Provenance,
} from "@/lib/domain/types";

export interface ProviderBundle<T> {
  data: T;
  provenance: Provenance;
  fromCache?: boolean;
}

export interface MappedGene {
  input: string;
  symbol?: string;
  entrezId?: string;
  ensemblId?: string;
  uniprotId?: string;
  status: MappingStatus;
  source: string;
  sourceVersion?: string;
  note?: string;
  alternatives?: string[];
}

export interface GeneMappingResult {
  rows: MappedGene[];
  notFound: string[];
  provenance: Provenance;
}

export interface StringNode {
  id: string;
  name: string;
  isInput: boolean;
}

export interface StringEdge {
  source: string;
  target: string;
  score: number;
  evidence: Record<string, number>;
}

export interface StringNetwork {
  nodes: StringNode[];
  edges: StringEdge[];
  version?: string;
  requiredScore: number;
}

export interface ReactomeAnalysis {
  pathways: PathwayHit[];
  token?: string;
  release?: string;
  submitted: string[];
  notFound: string[];
  pathwaysFound: number;
}

export interface StructureSearchHit {
  pdbId: string;
  title: string;
  method?: string;
  resolution?: number;
  organism?: string;
  ligandCodes: string[];
  releaseDate?: string;
}

export interface StructureEntity {
  entityId: string;
  description?: string;
  chainIds: string[];
  organism?: string;
  polymerType?: string;
}

export interface StructureLigand {
  code: string;
  name?: string;
  entityId?: string;
}

export interface StructureDetail extends StructureSearchHit {
  entities: StructureEntity[];
  ligands: StructureLigand[];
  sourceUrl: string;
}

export interface CompoundRecord {
  cid: string;
  name: string;
  inchikey: string;
  isomericSmiles?: string;
  canonicalSmiles?: string;
  formula?: string;
  molecularWeight?: number;
  sourceUrl: string;
  properties: Record<string, unknown>;
}

export interface CompoundSearchResult {
  compounds: CompoundRecord[];
  query: string;
  queryType: "name" | "cid" | "smiles" | "inchikey";
}

export interface LiteratureCount {
  gene: string;
  hitCount: number;
  query: string;
  retrievedAt: string;
}
