import { cacheKey, fetchProviderJson, mapLimit } from "./http";
import type { ProviderResponse } from "./http";
import type {
  ProviderBundle,
  StructureDetail,
  StructureEntity,
  StructureLigand,
  StructureSearchHit,
} from "./types";

const SEARCH_URL = "https://search.rcsb.org/rcsbsearch/v2/query";
const DATA_URL = "https://data.rcsb.org/rest/v1/core";
const STRUCTURE_URL = "https://www.rcsb.org/structure";
const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;
const CONCURRENCY = 3;
const MAX_RESULTS = 10;

interface RcsbSearchPayload {
  result_set?: Array<string | { identifier?: string }>;
}

interface RcsbEntry {
  rcsb_id?: string;
  struct?: { title?: string };
  exptl?: Array<{ method?: string }>;
  rcsb_entry_info?: { resolution_combined?: number[] };
  rcsb_entity_source_organism?: Array<{ scientific_name?: string }>;
  rcsb_accession_info?: { initial_release_date?: string };
  rcsb_entry_container_identifiers?: {
    polymer_entity_ids?: Array<string | number>;
    non_polymer_entity_ids?: Array<string | number>;
  };
}

interface RcsbPolymerEntity {
  rcsb_polymer_entity?: { pdbx_description?: string };
  rcsb_entity_source_organism?: Array<{ scientific_name?: string }>;
  rcsb_polymer_entity_container_identifiers?: {
    auth_asym_ids?: string[];
    label_asym_ids?: string[];
  };
}

interface RcsbNonPolymerEntity {
  nonpolymer_comp_id?: string;
  pdbx_entity_nonpoly?: { comp_id?: string; name?: string };
  rcsb_nonpolymer_entity?: {
    pdbx_description?: string;
    comp?: { name?: string };
  };
  rcsb_nonpolymer_entity_container_identifiers?: { nonpolymer_comp_id?: string };
  chem_comp?: { name?: string };
}

interface EntryWithIdentifier {
  identifier: string;
  entry: RcsbEntry;
}

function compact<T>(values: Array<T | null>): T[] {
  return values.filter((value): value is T => value !== null);
}

async function parseSearchResponse(response: Response): Promise<RcsbSearchPayload> {
  if (response.status === 204) return { result_set: [] };
  const text = await response.text();
  if (!text.trim()) return { result_set: [] };
  return JSON.parse(text) as RcsbSearchPayload;
}

async function fetchEntry(identifier: string): Promise<ProviderResponse<RcsbEntry>> {
  const id = identifier.trim().toUpperCase();
  return fetchProviderJson<RcsbEntry>({
    provider: "RCSB PDB",
    endpoint: "entry",
    url: `${DATA_URL}/entry/${encodeURIComponent(id)}`,
    cacheKey: cacheKey(["rcsb", "entry", id]),
    ttlSeconds: CACHE_TTL_SECONDS,
  });
}

/** Search hits intentionally leave ligand codes empty; the detail call resolves them. */
function toSearchHit(entry: RcsbEntry, identifier: string): StructureSearchHit {
  const method = entry.exptl?.[0]?.method;
  const resolution = entry.rcsb_entry_info?.resolution_combined?.[0];
  const organism = entry.rcsb_entity_source_organism?.[0]?.scientific_name;
  const releaseDate = entry.rcsb_accession_info?.initial_release_date;

  return {
    pdbId: (entry.rcsb_id ?? identifier).toUpperCase(),
    title: entry.struct?.title ?? "",
    ligandCodes: [],
    ...(method ? { method } : {}),
    ...(typeof resolution === "number" ? { resolution } : {}),
    ...(organism ? { organism } : {}),
    ...(releaseDate ? { releaseDate } : {}),
  };
}

function toStructureEntity(entityId: string, entity: RcsbPolymerEntity): StructureEntity {
  const identifiers = entity.rcsb_polymer_entity_container_identifiers;
  const description = entity.rcsb_polymer_entity?.pdbx_description;
  const chainIds = identifiers?.auth_asym_ids ?? identifiers?.label_asym_ids ?? [];
  const organism = entity.rcsb_entity_source_organism?.[0]?.scientific_name;

  return {
    entityId,
    chainIds: chainIds.filter((chain): chain is string => typeof chain === "string"),
    ...(description ? { description } : {}),
    ...(organism ? { organism } : {}),
  };
}

function toStructureLigand(entityId: string, entity: RcsbNonPolymerEntity): StructureLigand {
  const code =
    entity.nonpolymer_comp_id?.trim() ||
    entity.pdbx_entity_nonpoly?.comp_id?.trim() ||
    entity.rcsb_nonpolymer_entity_container_identifiers?.nonpolymer_comp_id?.trim() ||
    entityId;
  const name =
    entity.rcsb_nonpolymer_entity?.comp?.name ??
    entity.chem_comp?.name ??
    entity.pdbx_entity_nonpoly?.name ??
    entity.rcsb_nonpolymer_entity?.pdbx_description;

  return {
    code,
    entityId,
    ...(name ? { name } : {}),
  };
}

/**
 * Full-text structure search against RCSB PDB. Search metadata is fetched for up to ten
 * entries; an entry that fails to resolve is skipped rather than failing the whole search.
 */
export async function searchStructures(
  query: string,
  opts?: { rows?: number }
): Promise<ProviderBundle<StructureSearchHit[]>> {
  const rows = Math.max(1, opts?.rows ?? 15);
  const body = {
    query: {
      type: "terminal",
      service: "full_text",
      parameters: { value: query },
    },
    return_type: "entry",
    request_options: {
      paginate: { start: 0, rows },
      results_verbosity: "compact",
      sort: [{ sort_by: "score", direction: "desc" }],
    },
  };

  const search = await fetchProviderJson<RcsbSearchPayload>({
    provider: "RCSB PDB",
    endpoint: "search",
    url: SEARCH_URL,
    cacheKey: cacheKey(["rcsb", "search", "v2", query, rows]),
    ttlSeconds: CACHE_TTL_SECONDS,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    parse: parseSearchResponse,
  });

  const identifiers = (search.data.result_set ?? [])
    .map((hit) => (typeof hit === "string" ? hit : hit.identifier))
    .filter((identifier): identifier is string => typeof identifier === "string" && !!identifier)
    .slice(0, MAX_RESULTS);

  if (identifiers.length === 0) {
    return { data: [], provenance: search.provenance };
  }

  const entries = await mapLimit(identifiers, CONCURRENCY, async (identifier) => {
    try {
      const response = await fetchEntry(identifier);
      return { identifier, entry: response.data } satisfies EntryWithIdentifier;
    } catch {
      return null;
    }
  });

  return {
    data: compact(entries).map(({ identifier, entry }) => toSearchHit(entry, identifier)),
    provenance: search.provenance,
  };
}

/**
 * Resolves polymer entities, chains and non-polymer ligands for one PDB entry.
 * Entity sub-requests fail soft so a partially annotated entry is still usable.
 */
export async function getStructureDetail(pdbId: string): Promise<ProviderBundle<StructureDetail>> {
  const entryId = pdbId.trim().toUpperCase();
  const entryResponse = await fetchEntry(entryId);
  const entry = entryResponse.data;
  const container = entry.rcsb_entry_container_identifiers;

  const polymerIds = (container?.polymer_entity_ids ?? []).map(String);
  const nonPolymerIds = (container?.non_polymer_entity_ids ?? []).map(String);

  const [entities, ligands] = await Promise.all([
    mapLimit(polymerIds, CONCURRENCY, async (entityId) => {
      try {
        const response = await fetchProviderJson<RcsbPolymerEntity>({
          provider: "RCSB PDB",
          endpoint: "polymer_entity",
          url: `${DATA_URL}/polymer_entity/${encodeURIComponent(entryId)}/${encodeURIComponent(entityId)}`,
          cacheKey: cacheKey(["rcsb", "polymer_entity", entryId.toUpperCase(), entityId]),
          ttlSeconds: CACHE_TTL_SECONDS,
        });
        return toStructureEntity(entityId, response.data);
      } catch {
        return null;
      }
    }),
    mapLimit(nonPolymerIds, CONCURRENCY, async (entityId) => {
      try {
        const response = await fetchProviderJson<RcsbNonPolymerEntity>({
          provider: "RCSB PDB",
          endpoint: "nonpolymer_entity",
          url: `${DATA_URL}/nonpolymer_entity/${encodeURIComponent(entryId)}/${encodeURIComponent(entityId)}`,
          cacheKey: cacheKey(["rcsb", "nonpolymer_entity", entryId.toUpperCase(), entityId]),
          ttlSeconds: CACHE_TTL_SECONDS,
        });
        return toStructureLigand(entityId, response.data);
      } catch {
        return null;
      }
    }),
  ]);

  const resolvedEntities = compact(entities);
  const resolvedLigands = compact(ligands);
  const ligandCodes = [...new Set(resolvedLigands.map((ligand) => ligand.code))];
  const base = toSearchHit(entry, entryId);
  const organism = base.organism ?? resolvedEntities.find((entity) => entity.organism)?.organism;

  return {
    data: {
      ...base,
      ...(organism ? { organism } : {}),
      ligandCodes,
      entities: resolvedEntities,
      ligands: resolvedLigands,
      sourceUrl: `${STRUCTURE_URL}/${entryId.toUpperCase()}`,
    },
    provenance: entryResponse.provenance,
  };
}
