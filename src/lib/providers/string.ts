import { cacheKey, fetchProviderJson } from "./http";
import type { ProviderBundle, StringEdge, StringNetwork, StringNode } from "./types";

const VERSION_URL = "https://string-db.org/api/tsv/version";
const NETWORK_URL = "https://string-db.org/api/json/network";
const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;
const DEFAULT_TAXID = 9606;
const DEFAULT_REQUIRED_SCORE = 400;
const DEFAULT_CALLER_IDENTITY = "BioTargetAI";

interface StringEdgePayload {
  preferredName_A?: string;
  preferredName_B?: string;
  score?: number | string;
  nscore?: number | string;
  fscore?: number | string;
  pscore?: number | string;
  ascore?: number | string;
  escore?: number | string;
  dscore?: number | string;
  tscore?: number | string;
}

function toNumber(value: number | string | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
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

/** The TSV version endpoint returns a header line followed by the release. */
function parseVersion(text: string): string | undefined {
  const lines = text.trim().split(/\r?\n/);
  const version = lines[1]?.split("\t")[0]?.trim();
  return version || undefined;
}

async function fetchVersion(): Promise<string | undefined> {
  try {
    const response = await fetchProviderJson<string>({
      provider: "STRING",
      endpoint: "version",
      url: VERSION_URL,
      cacheKey: cacheKey(["string", "version", "tsv"]),
      ttlSeconds: CACHE_TTL_SECONDS,
      parse: async (result) => result.text(),
    });
    return parseVersion(response.data);
  } catch {
    // The release is supplementary metadata; a version lookup must not block the network.
    return undefined;
  }
}

/**
 * Fetches the STRING interaction network for a gene list and derives a node list from
 * the returned edges. Input genes without any edge are retained as isolated nodes.
 */
export async function fetchStringNetwork(
  genes: string[],
  opts?: { taxid?: number; requiredScore?: number; callerIdentity?: string }
): Promise<ProviderBundle<StringNetwork>> {
  const requested = normaliseGenes(genes);
  const taxid = opts?.taxid ?? DEFAULT_TAXID;
  const requiredScore = opts?.requiredScore ?? DEFAULT_REQUIRED_SCORE;
  const callerIdentity = opts?.callerIdentity ?? DEFAULT_CALLER_IDENTITY;

  if (requested.length === 0) {
    return {
      data: { nodes: [], edges: [], requiredScore },
      provenance: {
        provider: "STRING",
        retrievedAt: new Date().toISOString(),
        query: { endpoint: "network", taxid, requiredScore },
      },
    };
  }

  const identifierList = requested.map((gene) => encodeURIComponent(gene)).join("%0d");
  const url =
    `${NETWORK_URL}?identifiers=${identifierList}` +
    `&species=${taxid}&required_score=${requiredScore}` +
    `&caller_identity=${encodeURIComponent(callerIdentity)}`;

  const cacheGenes = [...requested.map((gene) => gene.toUpperCase())].sort();

  const [version, network] = await Promise.all([
    fetchVersion(),
    fetchProviderJson<StringEdgePayload[]>({
      provider: "STRING",
      endpoint: "network",
      url,
      cacheKey: cacheKey(["string", "network", cacheGenes, taxid, requiredScore]),
      ttlSeconds: CACHE_TTL_SECONDS,
    }),
  ]);

  const inputKeys = new Set(requested.map((gene) => gene.toUpperCase()));
  const nodesByKey = new Map<string, StringNode>();
  const edges: StringEdge[] = [];

  function ensureNode(name: string): StringNode {
    const key = name.toUpperCase();
    const existing = nodesByKey.get(key);
    if (existing) return existing;
    const node: StringNode = { id: name, name, isInput: inputKeys.has(key) };
    nodesByKey.set(key, node);
    return node;
  }

  for (const edge of network.data) {
    const sourceName = edge.preferredName_A?.trim();
    const targetName = edge.preferredName_B?.trim();
    if (!sourceName || !targetName) continue;

    const source = ensureNode(sourceName);
    const target = ensureNode(targetName);

    edges.push({
      source: source.id,
      target: target.id,
      score: toNumber(edge.score),
      evidence: {
        nscore: toNumber(edge.nscore),
        fscore: toNumber(edge.fscore),
        pscore: toNumber(edge.pscore),
        ascore: toNumber(edge.ascore),
        escore: toNumber(edge.escore),
        dscore: toNumber(edge.dscore),
        tscore: toNumber(edge.tscore),
      },
    });
  }

  for (const gene of requested) {
    ensureNode(gene);
  }

  const data: StringNetwork = {
    nodes: [...nodesByKey.values()],
    edges,
    requiredScore,
    ...(version ? { version } : {}),
  };

  return {
    data,
    provenance: {
      ...network.provenance,
      ...(version ? { version } : {}),
    },
  };
}
