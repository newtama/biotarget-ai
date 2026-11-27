import type { Provenance } from "@/lib/domain/types";
import { cacheKey, fetchProviderJson, mapLimit } from "./http";
import type { LiteratureCount } from "./types";

const SEARCH_URL = "https://www.ebi.ac.uk/europepmc/webservices/rest/search";
const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_GENES = 24;
const CONCURRENCY = 3;

interface EuropePmcSearchPayload {
  hitCount?: number | string;
}

function buildQuery(gene: string): string {
  return `"${gene}" AND (docking OR inhibitor OR "drug target" OR structure)`;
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

function readHitCount(payload: EuropePmcSearchPayload): number {
  const raw = payload.hitCount;
  const parsed = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Counts literature mentioning each gene in a target-discovery context, capped at 24 genes
 * to keep the provider footprint predictable. The count is an observed Europe PMC hitCount.
 */
export async function countLiterature(
  genes: string[],
  opts?: { maxGenes?: number }
): Promise<{ counts: LiteratureCount[]; provenance: Provenance }> {
  const requested = normaliseGenes(genes);
  const limit = Math.max(0, Math.min(opts?.maxGenes ?? MAX_GENES, MAX_GENES));
  const selected = requested.slice(0, limit);

  if (selected.length === 0) {
    return {
      counts: [],
      provenance: {
        provider: "Europe PMC",
        retrievedAt: new Date().toISOString(),
        sourceUrl: SEARCH_URL,
        query: { endpoint: "search", maxGenes: limit },
      },
    };
  }

  const rows = await mapLimit(selected, CONCURRENCY, async (gene) => {
    const query = buildQuery(gene);
    const url = `${SEARCH_URL}?query=${encodeURIComponent(query)}&format=json&pageSize=1`;

    const response = await fetchProviderJson<EuropePmcSearchPayload>({
      provider: "Europe PMC",
      endpoint: "search",
      url,
      cacheKey: cacheKey(["europepmc", "search", gene.toUpperCase(), query]),
      ttlSeconds: CACHE_TTL_SECONDS,
      timeoutMs: 15_000,
      maxAttempts: 2,
    });

    return {
      gene,
      query,
      hitCount: readHitCount(response.data),
      retrievedAt: response.provenance.retrievedAt,
      provenance: response.provenance,
    };
  });

  const counts: LiteratureCount[] = rows.map((row) => ({
    gene: row.gene,
    hitCount: row.hitCount,
    query: row.query,
    retrievedAt: row.retrievedAt,
  }));

  const provenance: Provenance = rows[0]?.provenance ?? {
    provider: "Europe PMC",
    retrievedAt: new Date().toISOString(),
    sourceUrl: SEARCH_URL,
    query: { endpoint: "search", maxGenes: limit },
  };

  return { counts, provenance };
}
