import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStructureDetail, searchStructures } from "./rcsb";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function entryPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    rcsb_id: "4HHB",
    struct: { title: "Haemoglobin" },
    exptl: [{ method: "X-RAY DIFFRACTION" }],
    rcsb_entry_info: { resolution_combined: [1.74] },
    rcsb_entity_source_organism: [{ scientific_name: "Homo sapiens" }],
    rcsb_accession_info: { initial_release_date: "1984-03-07" },
    ...overrides,
  };
}

describe("searchStructures", () => {
  it("accepts RCSB's string result_set", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url === "https://search.rcsb.org/rcsbsearch/v2/query") {
        return jsonResponse({ result_set: ["4HHB"] });
      }
      if (url.endsWith("/entry/4HHB")) return jsonResponse(entryPayload());
      return jsonResponse({});
    });

    const result = await searchStructures("haemoglobin");
    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.pdbId).toBe("4HHB");
  });

  it("maps search identifiers onto compact entry metadata", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url === "https://search.rcsb.org/rcsbsearch/v2/query") {
        return jsonResponse({
          result_set: [{ identifier: "4HHB" }, { identifier: "1ABC" }],
        });
      }
      if (url.endsWith("/entry/4HHB")) return jsonResponse(entryPayload());
      if (url.endsWith("/entry/1ABC")) {
        return jsonResponse(
          entryPayload({
            rcsb_id: "1ABC",
            struct: { title: "Example structure" },
            exptl: [{ method: "ELECTRON MICROSCOPY" }],
            rcsb_entry_info: { resolution_combined: [3.1] },
            rcsb_entity_source_organism: [{ scientific_name: "Escherichia coli" }],
            rcsb_accession_info: { initial_release_date: "1990-01-01" },
          })
        );
      }
      return jsonResponse({});
    });

    const result = await searchStructures("haemoglobin");

    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toEqual({
      pdbId: "4HHB",
      title: "Haemoglobin",
      method: "X-RAY DIFFRACTION",
      resolution: 1.74,
      organism: "Homo sapiens",
      ligandCodes: [],
      releaseDate: "1984-03-07",
    });
    expect(result.data[1]).toMatchObject({
      pdbId: "1ABC",
      method: "ELECTRON MICROSCOPY",
      organism: "Escherichia coli",
    });

    const [searchInput, searchInit] = fetchMock.mock.calls[0] ?? [];
    expect(urlOf(searchInput ?? "")).toBe("https://search.rcsb.org/rcsbsearch/v2/query");
    const body = JSON.parse(String(searchInit?.body)) as {
      query: { parameters: { value: string } };
      request_options: { paginate: { rows: number } };
    };
    expect(body.query.parameters.value).toBe("haemoglobin");
    expect(body.request_options.paginate.rows).toBe(15);
  });

  it("returns an empty list when the search has no result set", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ total_count: 0 }));

    const result = await searchStructures("nothing matches this");

    expect(result.data).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns an empty list for a 204 response", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await searchStructures("nothing matches this");

    expect(result.data).toEqual([]);
  });
});

describe("getStructureDetail", () => {
  it("maps polymer chains and non-polymer ligands onto the entry", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url.endsWith("/entry/4HHB")) {
        return jsonResponse(
          entryPayload({
            rcsb_entry_container_identifiers: {
              polymer_entity_ids: ["1", "2"],
              non_polymer_entity_ids: ["3", "4"],
            },
          })
        );
      }
      if (url.endsWith("/polymer_entity/4HHB/1")) {
        return jsonResponse({
          rcsb_polymer_entity: { pdbx_description: "Haemoglobin subunit alpha" },
          rcsb_polymer_entity_container_identifiers: { auth_asym_ids: ["A", "B"] },
        });
      }
      if (url.endsWith("/polymer_entity/4HHB/2")) {
        return jsonResponse({
          rcsb_polymer_entity: { pdbx_description: "Haemoglobin subunit beta" },
          rcsb_polymer_entity_container_identifiers: { label_asym_ids: ["C", "D"] },
        });
      }
      if (url.endsWith("/nonpolymer_entity/4HHB/3")) {
        return jsonResponse({
          pdbx_entity_nonpoly: {
            comp_id: "HEM",
            name: "PROTOPORPHYRIN IX CONTAINING FE",
          },
        });
      }
      if (url.endsWith("/nonpolymer_entity/4HHB/4")) {
        return jsonResponse({
          nonpolymer_comp_id: "HOH",
          chem_comp: { name: "WATER" },
        });
      }
      return jsonResponse({});
    });

    const result = await getStructureDetail("4hhb");

    expect(result.data).toMatchObject({
      pdbId: "4HHB",
      title: "Haemoglobin",
      method: "X-RAY DIFFRACTION",
      resolution: 1.74,
      ligandCodes: ["HEM", "HOH"],
      sourceUrl: "https://www.rcsb.org/structure/4HHB",
    });
    expect(result.data.entities).toEqual([
      { entityId: "1", description: "Haemoglobin subunit alpha", chainIds: ["A", "B"] },
      { entityId: "2", description: "Haemoglobin subunit beta", chainIds: ["C", "D"] },
    ]);
    expect(result.data.ligands).toEqual([
      { code: "HEM", entityId: "3", name: "PROTOPORPHYRIN IX CONTAINING FE" },
      { code: "HOH", entityId: "4", name: "WATER" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
