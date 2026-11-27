import { cacheKey, fetchProviderJson, mapLimit } from "./http";
import type { GeneMappingResult, MappedGene } from "./types";

const QUERY_URL = "https://mygene.info/v3/query";
const CACHE_TTL_SECONDS = 30 * 24 * 60 * 60;
const DEFAULT_TAXID = 9606;
const CONCURRENCY = 4;
const FIELDS = "symbol,entrezgene,ensembl.gene,uniprot.Swiss-Prot,type";

type Namespace = "symbol" | "entrez" | "ensembl" | "uniprot";

interface MyGeneEnsemblRecord {
  gene?: string | string[];
}

interface MyGeneHit {
  symbol?: string;
  entrezgene?: string | number;
  ensembl?: MyGeneEnsemblRecord | MyGeneEnsemblRecord[];
  uniprot?: { "Swiss-Prot"?: string | string[] };
  type?: string | string[];
}

interface MyGeneQueryResponse {
  hits?: MyGeneHit[];
  notfound?: string[];
}

interface MappingFields {
  symbol?: string;
  entrezId?: string;
  ensemblId?: string;
  uniprotId?: string;
}

interface IdentifierEntry {
  input: string;
  key: string;
}

function firstString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) return entry.trim();
    }
    return undefined;
  }
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

function ensemblGene(
  value: MyGeneEnsemblRecord | MyGeneEnsemblRecord[] | undefined
): string | undefined {
  if (!value) return undefined;
  const records = Array.isArray(value) ? value : [value];
  for (const record of records) {
    const gene = firstString(record.gene);
    if (gene) return gene;
  }
  return undefined;
}

/** Extracts the identifiers we keep from the primary hit. */
function extractFields(hit: MyGeneHit): MappingFields {
  const symbol = hit.symbol?.trim();
  const entrezId = hit.entrezgene === undefined ? undefined : String(hit.entrezgene);
  const ensemblId = ensemblGene(hit.ensembl);
  const uniprotId = firstString(hit.uniprot?.["Swiss-Prot"]);

  return {
    ...(symbol ? { symbol } : {}),
    ...(entrezId ? { entrezId } : {}),
    ...(ensemblId ? { ensemblId } : {}),
    ...(uniprotId ? { uniprotId } : {}),
  };
}

function alternativeSymbols(hits: MyGeneHit[]): string[] {
  const seen = new Set<string>();
  const symbols: string[] = [];
  for (const hit of hits) {
    const symbol = hit.symbol?.trim();
    if (!symbol) continue;
    const key = symbol.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    symbols.push(symbol);
    if (symbols.length === 3) break;
  }
  return symbols;
}

function dedupeIdentifiers(identifiers: string[]): IdentifierEntry[] {
  const seen = new Set<string>();
  const unique: IdentifierEntry[] = [];
  for (const raw of identifiers) {
    const input = raw.trim();
    if (!input) continue;
    const key = input.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ input, key });
  }
  return unique;
}

function isProteinCoding(hit: MyGeneHit): boolean {
  if (hit.type === undefined) return true;
  if (Array.isArray(hit.type)) return hit.type.includes("protein-coding");
  return hit.type === "protein-coding";
}

/**
 * Prefers records whose symbol matches the input exactly and that are protein-coding.
 * This stops pseudogene and lncRNA aliases, such as PACERR for PTGS2, from making an
 * otherwise unambiguous symbol look ambiguous. Falls back to every hit when no exact
 * protein-coding record exists.
 */
function preferExactProteinCoding(hits: MyGeneHit[], input: string): MyGeneHit[] {
  const key = input.trim().toUpperCase();
  const preferred = hits.filter(
    (hit) => hit.symbol?.trim().toUpperCase() === key && isProteinCoding(hit)
  );
  return preferred.length > 0 ? preferred : hits;
}

/**
 * Resolves identifiers against MyGene.info, one query per identifier.
 *
 * Ambiguous identifiers keep the primary hit's identifiers for display but are never
 * accepted automatically; the caller must choose from the alternatives.
 */
export async function mapGenes(
  identifiers: string[],
  opts: { namespace: Namespace; taxid?: number }
): Promise<GeneMappingResult> {
  const taxid = opts.taxid ?? DEFAULT_TAXID;
  const unique = dedupeIdentifiers(identifiers);

  if (unique.length === 0) {
    return {
      rows: [],
      notFound: [],
      provenance: {
        provider: "MyGene.info",
        retrievedAt: new Date().toISOString(),
        query: { endpoint: "query", namespace: opts.namespace, taxid },
      },
    };
  }

  const responses = await mapLimit(unique, CONCURRENCY, async (entry) => {
    const params = new URLSearchParams({
      q: entry.input,
      scopes: opts.namespace,
      fields: FIELDS,
      species: String(taxid),
      size: "10",
    });

    return fetchProviderJson<MyGeneQueryResponse>({
      provider: "MyGene.info",
      endpoint: "query",
      url: `${QUERY_URL}?${params.toString()}`,
      cacheKey: cacheKey(["mygene", "query", opts.namespace, taxid, entry.key]),
      ttlSeconds: CACHE_TTL_SECONDS,
    });
  });

  const rows: MappedGene[] = [];
  const notFound: string[] = [];

  unique.forEach((entry, index) => {
    const response = responses[index];
    if (!response) return;

    const hits = preferExactProteinCoding(response.data.hits ?? [], entry.input);
    if (hits.length === 0) {
      rows.push({
        input: entry.input,
        status: "unmapped",
        source: "MyGene.info",
        note: "No matching record",
      });
      notFound.push(entry.input);
      return;
    }

    const primary = hits[0];
    if (!primary) return;

    if (hits.length === 1) {
      rows.push({
        input: entry.input,
        status: "accepted",
        source: "MyGene.info",
        ...extractFields(primary),
      });
      return;
    }

    const alternatives = alternativeSymbols(hits);
    rows.push({
      input: entry.input,
      status: "ambiguous",
      source: "MyGene.info",
      note: `${hits.length} candidate records`,
      ...extractFields(primary),
      ...(alternatives.length > 0 ? { alternatives } : {}),
    });
  });

  const provenance = responses[0]?.provenance ?? {
    provider: "MyGene.info",
    retrievedAt: new Date().toISOString(),
    query: { endpoint: "query", namespace: opts.namespace, taxid },
  };

  return { rows, notFound, provenance };
}
