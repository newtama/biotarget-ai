import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCompound3dSdf, searchCompounds } from "./pubchem";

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("searchCompounds", () => {
  it("maps PUG property records onto compound records", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        PropertyTable: {
          Properties: [
            {
              CID: 2244,
              Title: "Aspirin",
              MolecularFormula: "C9H8O4",
              MolecularWeight: "180.16",
              CanonicalSMILES: "CC(=O)OC1=CC=CC=C1C(=O)O",
              IsomericSMILES: "CC(=O)OC1=CC=CC=C1C(=O)O",
              InChIKey: "BSYNRYMUTXBXSQ-UHFFFAOYSA-N",
            },
          ],
        },
      })
    );

    const result = await searchCompounds("aspirin");

    expect(result.data.compounds).toEqual([
      {
        cid: "2244",
        name: "Aspirin",
        inchikey: "BSYNRYMUTXBXSQ-UHFFFAOYSA-N",
        isomericSmiles: "CC(=O)OC1=CC=CC=C1C(=O)O",
        canonicalSmiles: "CC(=O)OC1=CC=CC=C1C(=O)O",
        formula: "C9H8O4",
        molecularWeight: 180.16,
        sourceUrl: "https://pubchem.ncbi.nlm.nih.gov/compound/2244",
        properties: {
          CID: 2244,
          Title: "Aspirin",
          MolecularFormula: "C9H8O4",
          MolecularWeight: "180.16",
          CanonicalSMILES: "CC(=O)OC1=CC=CC=C1C(=O)O",
          IsomericSMILES: "CC(=O)OC1=CC=CC=C1C(=O)O",
          InChIKey: "BSYNRYMUTXBXSQ-UHFFFAOYSA-N",
        },
      },
    ]);

    const url = urlOf(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(url).toContain("/compound/name/aspirin/property/Title,MolecularFormula");
    expect(url).toContain("IsomericSMILES,InChIKey/JSON");
  });

  it("accepts the current SMILES property names", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        PropertyTable: {
          Properties: [
            {
              CID: "962",
              Title: "Water",
              MolecularFormula: "H2O",
              SMILES: "O",
              ConnectivitySMILES: "O",
              InChIKey: "XLYOFNOQVPJJNP-UHFFFAOYSA-N",
            },
          ],
        },
      })
    );

    const result = await searchCompounds("water");

    expect(result.data.compounds[0]).toMatchObject({
      cid: "962",
      canonicalSmiles: "O",
      isomericSmiles: "O",
      formula: "H2O",
    });
  });

  it("uses the requested namespace in the URL", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ PropertyTable: { Properties: [] } }));

    await searchCompounds("2244", { queryType: "cid" });

    const url = urlOf(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(url).toContain("/compound/cid/2244/property/");
  });

  it("treats a 404 as an empty result", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ Fault: { Code: "PUGREST.NotFound", Message: "No records found" } }, 404)
    );

    const result = await searchCompounds("definitely-not-a-compound");

    expect(result.data.compounds).toEqual([]);
    expect(result.data.queryType).toBe("name");
    expect(result.provenance.provider).toBe("PubChem");
  });
});

describe("fetchCompound3dSdf", () => {
  it("returns the SDF text payload", async () => {
    fetchMock.mockResolvedValue(
      new Response("2244\n  -OEChem-...\nM  END\n$$$$\n", { status: 200 })
    );

    const result = await fetchCompound3dSdf("2244");

    expect(result.sdf).toContain("M  END");
    expect(result.provenance.sourceUrl).toContain("/cid/2244/SDF?record_type=3d");
  });

  it("throws a descriptive error when the payload is empty", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 200 }));

    await expect(fetchCompound3dSdf("999999")).rejects.toThrow(
      "PubChem 3D conformer unavailable for CID 999999"
    );
  });
});
