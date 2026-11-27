import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchReactomeEnrichment } from "./reactome";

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

describe("fetchReactomeEnrichment", () => {
  it("maps pathway entities and enriches the leading pathways with hit genes", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url.includes("/identifiers/projection")) {
        return jsonResponse({
          summary: { token: "token-1" },
          pathways: [
            {
              stId: "R-HSA-2",
              name: "Apoptosis",
              entities: { total: 10, found: 2, pValue: 0.02, fdr: 0.04 },
            },
            {
              stId: "R-HSA-1",
              name: "p53 signalling",
              entities: { total: 20, found: 3, pValue: 0.001, fdr: 0.005 },
            },
          ],
          pathwaysFound: 2,
          identifiersNotFound: ["NOTAGENE"],
        });
      }
      if (url.includes("/found/entities/R-HSA-1")) {
        return jsonResponse({ identifiers: [{ id: "TP53" }, { id: "MDM2" }] });
      }
      if (url.includes("/found/entities/R-HSA-2")) {
        return jsonResponse({ identifiers: [{ id: "BAX" }] });
      }
      return jsonResponse({});
    });

    const result = await fetchReactomeEnrichment(["TP53", "MDM2"]);

    expect(result.data.pathways).toHaveLength(2);
    expect(result.data.pathways[0]).toMatchObject({
      stId: "R-HSA-1",
      name: "p53 signalling",
      pValue: 0.001,
      fdr: 0.005,
      hitCount: 3,
      found: 3,
      hitGenes: ["TP53", "MDM2"],
      sourceUrl: "https://reactome.org/content/detail/R-HSA-1",
    });
    expect(result.data.pathways[1]?.hitGenes).toEqual(["BAX"]);
    expect(result.data.token).toBe("token-1");
    expect(result.data.pathwaysFound).toBe(2);
    expect(result.data.notFound).toEqual(["NOTAGENE"]);
    expect(result.data.submitted).toEqual(["TP53", "MDM2"]);
  });

  it("posts the gene list as plain text with the species query parameter", async () => {
    fetchMock.mockImplementation(async (input) => {
      if (urlOf(input).includes("/identifiers/projection")) {
        return jsonResponse({ summary: {}, pathways: [] });
      }
      return jsonResponse({});
    });

    await fetchReactomeEnrichment(["TP53", "MDM2"], { pageSize: 25 });

    const [input, init] = fetchMock.mock.calls[0] ?? [];
    const url = new URL(urlOf(input ?? ""));
    expect(url.pathname).toBe("/AnalysisService/identifiers/projection");
    expect(url.searchParams.get("pageSize")).toBe("25");
    expect(url.searchParams.get("species")).toBe("Homo sapiens");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe("TP53\nMDM2");
  });

  it("succeeds with an empty pathway list when Reactome finds nothing", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ summary: { token: "token-2" }, pathways: [] }));

    const result = await fetchReactomeEnrichment(["TP53"]);

    expect(result.data.pathways).toEqual([]);
    expect(result.data.pathwaysFound).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
