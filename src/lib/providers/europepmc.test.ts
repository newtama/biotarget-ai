import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countLiterature } from "./europepmc";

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

describe("countLiterature", () => {
  it("reads hitCount per gene and deduplicates the input", async () => {
    fetchMock.mockImplementation(async (input) => {
      const query = new URL(urlOf(input)).searchParams.get("query") ?? "";
      if (query.startsWith('"TP53"')) return jsonResponse({ hitCount: 1234 });
      if (query.startsWith('"MDM2"')) return jsonResponse({ hitCount: "56" });
      return jsonResponse({});
    });

    const result = await countLiterature(["TP53", "tp53", "MDM2"]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.counts).toHaveLength(2);
    expect(result.counts[0]).toMatchObject({
      gene: "TP53",
      hitCount: 1234,
      query: '"TP53" AND (docking OR inhibitor OR "drug target" OR structure)',
    });
    expect(result.counts[1]).toMatchObject({ gene: "MDM2", hitCount: 56 });
    expect(Number.isNaN(Date.parse(result.counts[0]?.retrievedAt ?? ""))).toBe(false);
    expect(result.provenance.provider).toBe("Europe PMC");
  });

  it("caps the gene list at 24 even when maxGenes is larger", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ hitCount: 1 }));

    const genes = Array.from({ length: 30 }, (_, index) => `GENE${index + 1}`);
    const result = await countLiterature(genes, { maxGenes: 100 });

    expect(result.counts).toHaveLength(24);
    expect(fetchMock).toHaveBeenCalledTimes(24);
  });

  it("returns no rows and no request when the gene list is empty", async () => {
    const result = await countLiterature([]);

    expect(result.counts).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
