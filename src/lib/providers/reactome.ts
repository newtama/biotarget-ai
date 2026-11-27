import type { PathwayHit } from "@/lib/domain/types";
import { cacheKey, fetchProviderJson, mapLimit } from "./http";
import type { ProviderBundle, ReactomeAnalysis } from "./types";

const ANALYSIS_URL = "https://reactome.org/AnalysisService/identifiers/projection";
const TOKEN_URL = "https://reactome.org/AnalysisService/token";
const DETAIL_URL = "https://reactome.org/content/detail";
const CACHE_TTL_SECONDS = 24 * 60 * 60;
const DEFAULT_TAXID = 9606;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PATHWAYS_WITH_GENES = 12;
const CONCURRENCY = 3;

const SPECIES_BY_TAXID: Record<number, string> = {
  9606: "Homo sapiens",
  10090: "Mus musculus",
  10116: "Rattus norvegicus",
  559292: "Saccharomyces cerevisiae",
  7227: "Drosophila melanogaster",
  6239: "Caenorhabditis elegans",
};

interface ReactomeEntitiesPayload {
  total?: number;
  found?: number;
  pValue?: number;
  fdr?: number;
}

interface ReactomePathwayPayload {
  stId?: string;
  name?: string;
  entities?: ReactomeEntitiesPayload;
}

interface ReactomeAnalysisPayload {
  summary?: { token?: string };
  pathways?: ReactomePathwayPayload[];
  pathwaysFound?: number;
  identifiersNotFound?: unknown;
  release?: string;
}

interface ReactomeFoundEntitiesPayload {
  identifiers?: Array<{ id?: string }>;
}

function speciesForTaxid(taxid: number): string {
  return SPECIES_BY_TAXID[taxid] ?? "Homo sapiens";
}

function normaliseGenes(genes: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const raw of genes) {
    const gene = raw.trim();
    if (!gene) continue;
    const key = gene.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(gene);
  }
  return unique;
}

/** Reactome returns either identifiers or a count depending on the endpoint version. */
function extractNotFound(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const notFound: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim()) {
      notFound.push(item.trim());
    } else if (typeof item === "object" && item !== null && "id" in item) {
      const id = (item as { id?: unknown }).id;
      if (typeof id === "string" && id.trim()) notFound.push(id.trim());
    }
  }
  return notFound;
}

async function fetchHitGenes(token: string, stId: string): Promise<string[]> {
  try {
    const response = await fetchProviderJson<ReactomeFoundEntitiesPayload>({
      provider: "Reactome",
      endpoint: "found/entities",
      url: `${TOKEN_URL}/${encodeURIComponent(token)}/found/entities/${encodeURIComponent(stId)}`,
      cacheKey: cacheKey(["reactome", "found-entities", token, stId]),
      ttlSeconds: CACHE_TTL_SECONDS,
      timeoutMs: 8000,
      maxAttempts: 1,
    });

    const identifiers = response.data.identifiers ?? [];
    const genes: string[] = [];
    for (const identifier of identifiers) {
      if (typeof identifier.id === "string" && identifier.id.trim()) {
        genes.push(identifier.id.trim());
      }
    }
    return genes;
  } catch {
    // Hit genes are supplementary; badge the pathway as analysed even if this lookup fails.
    return [];
  }
}

/**
 * Runs Reactome's projection analysis and enriches the leading pathways with their hit genes.
 * Pathways are ordered by FDR ascending so the strongest signals appear first.
 */
export async function fetchReactomeEnrichment(
  genes: string[],
  opts?: { taxid?: number; pageSize?: number }
): Promise<ProviderBundle<ReactomeAnalysis>> {
  const submitted = normaliseGenes(genes);
  const taxid = opts?.taxid ?? DEFAULT_TAXID;
  const pageSize = opts?.pageSize ?? DEFAULT_PAGE_SIZE;

  if (submitted.length === 0) {
    return {
      data: { pathways: [], submitted: [], notFound: [], pathwaysFound: 0 },
      provenance: {
        provider: "Reactome",
        retrievedAt: new Date().toISOString(),
        query: { endpoint: "identifiers/projection", taxid, pageSize },
      },
    };
  }

  const species = speciesForTaxid(taxid);
  const url = `${ANALYSIS_URL}?pageSize=${pageSize}&page=1&species=${encodeURIComponent(species)}`;
  const cacheGenes = [...submitted.map((gene) => gene.toUpperCase())].sort();

  const response = await fetchProviderJson<ReactomeAnalysisPayload>({
    provider: "Reactome",
    endpoint: "identifiers/projection",
    url,
    cacheKey: cacheKey(["reactome", "projection", cacheGenes, taxid, pageSize]),
    ttlSeconds: CACHE_TTL_SECONDS,
    timeoutMs: 45_000,
    maxAttempts: 2,
    init: {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: submitted.join("\n"),
    },
  });

  const payload = response.data;
  const token = payload.summary?.token;
  const pathways: PathwayHit[] = [];

  for (const pathway of payload.pathways ?? []) {
    if (!pathway.stId || !pathway.name) continue;
    const entities = pathway.entities ?? {};
    const found = entities.found ?? 0;
    pathways.push({
      stId: pathway.stId,
      name: pathway.name,
      pValue: entities.pValue ?? 1,
      fdr: entities.fdr ?? 1,
      hitCount: found,
      found,
      hitGenes: [],
      sourceUrl: `${DETAIL_URL}/${pathway.stId}`,
    });
  }

  pathways.sort((a, b) => a.fdr - b.fdr);

  if (token) {
    const top = pathways.slice(0, MAX_PATHWAYS_WITH_GENES);
    const hitLists = await mapLimit(top, CONCURRENCY, (pathway) =>
      fetchHitGenes(token, pathway.stId)
    );
    top.forEach((pathway, index) => {
      pathway.hitGenes = hitLists[index] ?? [];
    });
  }

  const release = payload.release?.trim() || undefined;
  const data: ReactomeAnalysis = {
    pathways,
    submitted,
    notFound: extractNotFound(payload.identifiersNotFound),
    pathwaysFound: payload.pathwaysFound ?? pathways.length,
    ...(token ? { token } : {}),
    ...(release ? { release } : {}),
  };

  return {
    data,
    provenance: {
      ...response.provenance,
      ...(release ? { version: release } : {}),
    },
  };
}
