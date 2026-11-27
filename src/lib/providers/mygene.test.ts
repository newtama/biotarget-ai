import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mapGenes } from "./mygene";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function queriedIdentifier(input: RequestInfo | URL): string {
  return new URL(urlOf(input)).searchParams.get("q") ?? "";
}

describe("mapGenes", () => {
  it("accepts a single hit and extracts every identifier type", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({
        hits: [
          {
            symbol: "TP53",
            entrezgene: 7157,
            ensembl: { gene: "ENSG00000141510" },
            uniprot: { "Swiss-Prot": "P04637" },
          },
        ],
      })
    );

    const result = await mapGenes(["TP53"], { namespace: "symbol" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      input: "TP53",
      status: "accepted",
      symbol: "TP53",
      entrezId: "7157",
      ensemblId: "ENSG00000141510",
      uniprotId: "P04637",
      source: "MyGene.info",
    });
    expect(result.notFound).toEqual([]);
  });

  it("deduplicates identifiers case-insensitively and skips blank input", async () => {
    fetchMock.mockImplementation(async (input) => {
      const query = queriedIdentifier(input);
      if (query.toUpperCase() !== "TP53") return jsonResponse({ hits: [] });
      return jsonResponse({ hits: [{ symbol: "TP53", entrezgene: 7157 }] });
    });

    const result = await mapGenes(["TP53", "tp53", "  "], { namespace: "symbol" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.input).toBe("TP53");
  });

  it("prefers the exact protein-coding hit over PACERR-style decoys", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        hits: [
          {
            symbol: "PTGS2",
            entrezgene: 5743,
            type: "protein-coding",
            ensembl: { gene: "ENSG00000073756" },
          },
          { symbol: "PACERR", entrezgene: 102725121, type: "lncRNA" },
          { symbol: "PTGS2", entrezgene: 999999, type: "pseudo" },
        ],
      })
    );

    const result = await mapGenes(["PTGS2"], { namespace: "symbol" });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      input: "PTGS2",
      status: "accepted",
      symbol: "PTGS2",
      entrezId: "5743",
      ensemblId: "ENSG00000073756",
    });
    expect(result.rows[0]?.alternatives).toBeUndefined();
  });

  it("falls back to every hit when no exact symbol match exists", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        hits: [
          {
            symbol: "TP53",
            entrezgene: 7157,
            type: "protein-coding",
            ensembl: [{ gene: ["ENSG00000141510", "ENSG00000288183"] }],
            uniprot: { "Swiss-Prot": ["P04637", "A0A2R8Y2N1"] },
          },
          { symbol: "TP53TG1", entrezgene: 11209, type: "protein-coding" },
          { symbol: "TP53I3", entrezgene: 9540, type: "protein-coding" },
          { symbol: "TP53BP1", entrezgene: 7158, type: "protein-coding" },
        ],
      })
    );

    const result = await mapGenes(["P53"], { namespace: "symbol" });

    expect(result.rows[0]).toMatchObject({
      input: "P53",
      status: "ambiguous",
      note: "4 candidate records",
      alternatives: ["TP53", "TP53TG1", "TP53I3"],
      ensemblId: "ENSG00000141510",
      uniprotId: "P04637",
    });
    expect(result.notFound).toEqual([]);
  });

  it("reports zero hits as unmapped", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ hits: [] }));

    const result = await mapGenes(["NOTAGENE"], { namespace: "symbol", taxid: 10090 });

    expect(result.rows[0]).toMatchObject({
      input: "NOTAGENE",
      status: "unmapped",
      source: "MyGene.info",
    });
    expect(result.notFound).toEqual(["NOTAGENE"]);
    expect(result.provenance.provider).toBe("MyGene.info");
  });

  it("sends the namespace, fields and species as query parameters", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ hits: [] }));

    await mapGenes(["ENSG00000141510"], { namespace: "ensembl", taxid: 10090 });

    const url = new URL(urlOf(fetchMock.mock.calls[0]?.[0] ?? ""));
    expect(url.pathname).toBe("/v3/query");
    expect(url.searchParams.get("scopes")).toBe("ensembl");
    expect(url.searchParams.get("species")).toBe("10090");
    expect(url.searchParams.get("fields")).toBe(
      "symbol,entrezgene,ensembl.gene,uniprot.Swiss-Prot,type"
    );
    expect(url.searchParams.get("size")).toBe("10");
  });
});
