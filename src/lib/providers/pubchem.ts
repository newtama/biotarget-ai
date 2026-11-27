import type { Provenance } from "@/lib/domain/types";
import { cacheKey, fetchProviderJson } from "./http";
import type { CompoundRecord, CompoundSearchResult, ProviderBundle } from "./types";

const PUG_BASE = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound";
const COMPOUND_URL = "https://pubchem.ncbi.nlm.nih.gov/compound";
const CACHE_TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_RESULTS = 10;
const PROPERTIES = [
  "Title",
  "MolecularFormula",
  "MolecularWeight",
  "CanonicalSMILES",
  "IsomericSMILES",
  "InChIKey",
].join(",");

type QueryType = "name" | "cid" | "smiles" | "inchikey";
type PubChemQueryType = CompoundSearchResult["queryType"];

interface PubChemProperty {
  CID?: number | string;
  Title?: string;
  MolecularFormula?: string;
  MolecularWeight?: string | number;
  CanonicalSMILES?: string;
  IsomericSMILES?: string;
  SMILES?: string;
  ConnectivitySMILES?: string;
  InChIKey?: string;
}

interface PugPropertyPayload {
  PropertyTable?: { Properties?: PubChemProperty[] };
}

function toCompound(record: PubChemProperty): CompoundRecord | null {
  if (record.CID === undefined) return null;

  const cid = String(record.CID);
  const inchikey = record.InChIKey ?? "";
  const molecularWeight = Number(record.MolecularWeight);
  // PubChem renamed these properties; accept both the legacy and current spellings.
  const isomericSmiles = record.IsomericSMILES ?? record.SMILES;
  const canonicalSmiles = record.CanonicalSMILES ?? record.ConnectivitySMILES ?? record.SMILES;

  return {
    cid,
    name: record.Title?.trim() || inchikey || `CID ${cid}`,
    inchikey,
    sourceUrl: `${COMPOUND_URL}/${cid}`,
    ...(isomericSmiles ? { isomericSmiles } : {}),
    ...(canonicalSmiles ? { canonicalSmiles } : {}),
    ...(record.MolecularFormula ? { formula: record.MolecularFormula } : {}),
    ...(Number.isFinite(molecularWeight) ? { molecularWeight } : {}),
    properties: Object.fromEntries(Object.entries(record)),
  };
}

/** A PUG 404 is a valid empty search; every other provider error is rethrown. */
function isNotFound(error: unknown): boolean {
  return error instanceof Error && /returned 404(?:$|[:\s])/.test(error.message);
}

function emptyResult(
  query: string,
  queryType: PubChemQueryType,
  url: string
): ProviderBundle<CompoundSearchResult> {
  return {
    data: { compounds: [], query, queryType },
    provenance: {
      provider: "PubChem",
      retrievedAt: new Date().toISOString(),
      sourceUrl: url,
      query: { endpoint: "property", queryType },
    },
  };
}

/**
 * Searches PubChem by name, CID, SMILES or InChIKey and returns the first ten property records.
 * A missing compound (HTTP 404) is reported as an empty result rather than an error.
 */
export async function searchCompounds(
  query: string,
  opts?: { queryType?: QueryType }
): Promise<ProviderBundle<CompoundSearchResult>> {
  const queryType = opts?.queryType ?? "name";
  const url = `${PUG_BASE}/${queryType}/${encodeURIComponent(query)}/property/${PROPERTIES}/JSON`;

  try {
    const response = await fetchProviderJson<PugPropertyPayload>({
      provider: "PubChem",
      endpoint: "property",
      url,
      cacheKey: cacheKey(["pubchem", "property", queryType, query]),
      ttlSeconds: CACHE_TTL_SECONDS,
    });

    const records = response.data.PropertyTable?.Properties ?? [];
    const compounds = records
      .map(toCompound)
      .filter((compound): compound is CompoundRecord => compound !== null)
      .slice(0, MAX_RESULTS);

    return {
      data: { compounds, query, queryType },
      provenance: response.provenance,
    };
  } catch (error) {
    if (isNotFound(error)) return emptyResult(query, queryType, url);
    throw error;
  }
}

/** Fetches the PubChem 3D conformer as an SDF block. Throws when no 3D record exists. */
export async function fetchCompound3dSdf(
  cid: string
): Promise<{ sdf: string; provenance: Provenance }> {
  const identifier = cid.trim();

  try {
    const response = await fetchProviderJson<string>({
      provider: "PubChem",
      endpoint: "sdf-3d",
      url: `${PUG_BASE}/cid/${encodeURIComponent(identifier)}/SDF?record_type=3d`,
      cacheKey: cacheKey(["pubchem", "sdf-3d", identifier]),
      ttlSeconds: CACHE_TTL_SECONDS,
      parse: async (result) => result.text(),
    });

    if (!response.data.trim()) {
      throw new Error("empty SDF payload");
    }

    return { sdf: response.data, provenance: response.provenance };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`PubChem 3D conformer unavailable for CID ${identifier}: ${reason}`);
  }
}
