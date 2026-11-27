import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchStringNetwork } from "./string";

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

describe("fetchStringNetwork", () => {
  it("derives unique nodes and numeric evidence from the returned edges", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url.includes("/api/tsv/version")) {
        return new Response("string_version\n12.5\n", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        });
      }
      return jsonResponse([
        {
          preferredName_A: "TP53",
          preferredName_B: "MDM2",
          score: 0.995,
          nscore: "0.4",
          fscore: 0.3,
          pscore: 0.2,
          ascore: "0.1",
          escore: 0.05,
          dscore: 0.04,
          tscore: 0.03,
        },
      ]);
    });

    const result = await fetchStringNetwork(["TP53", "mdm2", "CDKN1A"]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.data.version).toBe("12.5");
    expect(result.data.requiredScore).toBe(400);
    expect(result.data.edges).toHaveLength(1);
    expect(result.data.edges[0]).toMatchObject({ source: "TP53", target: "MDM2", score: 0.995 });
    expect(result.data.edges[0]?.evidence).toMatchObject({
      nscore: 0.4,
      ascore: 0.1,
      tscore: 0.03,
    });

    const nodes = new Map(result.data.nodes.map((node) => [node.name.toUpperCase(), node]));
    expect(nodes.size).toBe(3);
    expect(nodes.get("TP53")?.isInput).toBe(true);
    expect(nodes.get("MDM2")?.isInput).toBe(true);
    expect(nodes.get("MDM2")?.name).toBe("MDM2");
    expect(nodes.get("CDKN1A")).toMatchObject({ isInput: true });
    expect(nodes.get("CDKN1A")?.id).toBe("CDKN1A");
  });

  it("marks edge-only partners as non-input nodes", async () => {
    fetchMock.mockImplementation(async (input) => {
      if (urlOf(input).includes("/api/tsv/version")) {
        return new Response("string_version\n12.5\n", { status: 200 });
      }
      return jsonResponse([{ preferredName_A: "TP53", preferredName_B: "BAX", score: 700 }]);
    });

    const result = await fetchStringNetwork(["TP53"]);

    const bax = result.data.nodes.find((node) => node.name === "BAX");
    expect(bax?.isInput).toBe(false);
  });

  it("requests the network with encoded identifiers, species and score threshold", async () => {
    fetchMock.mockImplementation(async (input) => {
      if (urlOf(input).includes("/api/tsv/version")) {
        return new Response("string_version\n12.5\n", { status: 200 });
      }
      return jsonResponse([]);
    });

    await fetchStringNetwork(["TP53", "MDM2"], { taxid: 10090, requiredScore: 700 });

    const networkUrl = fetchMock.mock.calls
      .map(([input]) => urlOf(input))
      .find((url) => url.includes("/api/json/network"));
    expect(networkUrl).toBeDefined();

    const parsed = new URL(networkUrl ?? "");
    expect(parsed.searchParams.get("identifiers")).toBe("TP53\rMDM2");
    expect(parsed.searchParams.get("species")).toBe("10090");
    expect(parsed.searchParams.get("required_score")).toBe("700");
    expect(parsed.searchParams.get("caller_identity")).toBe("BioTargetAI");
  });

  it("returns an empty network without calling the provider when no genes are supplied", async () => {
    const result = await fetchStringNetwork([]);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.data).toEqual({ nodes: [], edges: [], requiredScore: 400 });
  });
});
