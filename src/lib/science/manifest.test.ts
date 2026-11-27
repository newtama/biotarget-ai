import { describe, expect, it } from "vitest";
import { DEFAULT_SCORING, type ReportManifest } from "@/lib/domain/types";
import { buildManifest, manifestChecksum, type BuildManifestInput } from "./manifest";

const NOW = new Date("2026-11-27T10:00:00.000Z");

const RUNS: ReportManifest["runs"] = [
  { id: "run_b", type: "pathway", status: "succeeded" },
  { id: "run_a", type: "mapping", status: "succeeded" },
];

const ASSETS: ReportManifest["assets"] = [
  { id: "asset_b", filename: "b.json", sha256: "b".repeat(64), bytes: 2 },
  { id: "asset_a", filename: "a.json", sha256: "a".repeat(64), bytes: 1 },
];

function makeInput(overrides: Partial<BuildManifestInput> = {}): BuildManifestInput {
  return {
    project: { id: "proj_1", name: "Kinase study", organism: "Homo sapiens" },
    runs: RUNS,
    assets: ASSETS,
    providerVersions: { string: "12.0", alphafold: "v4", pubchem: "2026.05" },
    scoring: DEFAULT_SCORING,
    appVersion: "1.2.3",
    now: NOW,
    ...overrides,
  };
}

describe("buildManifest", () => {
  it("builds the versioned manifest envelope", () => {
    const manifest = buildManifest(makeInput());

    expect(manifest.schemaVersion).toBe("biotarget.manifest/1.0");
    expect(manifest.generatedAt).toBe("2026-11-27T10:00:00.000Z");
    expect(manifest.project).toEqual({
      id: "proj_1",
      name: "Kinase study",
      organism: "Homo sapiens",
    });
    expect(manifest.environment).toEqual({
      app: "1.2.3",
      node: process.version,
      platform: process.platform,
    });
    expect(manifest.scoring).toEqual(DEFAULT_SCORING);
    expect(manifest.scoring).not.toBe(DEFAULT_SCORING);
    expect(manifest.scoring.weights).not.toBe(DEFAULT_SCORING.weights);
  });

  it("sorts runs, assets and provider version keys deterministically", () => {
    const manifest = buildManifest(makeInput());

    expect(manifest.runs.map((run) => run.id)).toEqual(["run_a", "run_b"]);
    expect(manifest.assets.map((asset) => asset.id)).toEqual(["asset_a", "asset_b"]);
    expect(Object.keys(manifest.providerVersions)).toEqual(["alphafold", "pubchem", "string"]);
  });

  it("produces the same manifest for differently ordered inputs", () => {
    const first = buildManifest(makeInput());
    const second = buildManifest(
      makeInput({
        runs: [...RUNS].reverse(),
        assets: [...ASSETS].reverse(),
        providerVersions: { pubchem: "2026.05", string: "12.0", alphafold: "v4" },
      })
    );

    expect(second).toEqual(first);
  });

  it("uses a default app label when no version is supplied", () => {
    const input = makeInput();
    delete input.appVersion;
    const manifest = buildManifest(input);

    expect(manifest.environment.app).toBe("biotarget-ai");
  });

  it("does not mutate the supplied arrays", () => {
    const runs = [...RUNS];
    buildManifest(makeInput({ runs }));

    expect(runs.map((run) => run.id)).toEqual(["run_b", "run_a"]);
  });
});

describe("manifestChecksum", () => {
  it("returns a stable sha256 hex digest for equivalent manifests", () => {
    const first = buildManifest(makeInput());
    const second = buildManifest(
      makeInput({
        runs: [...RUNS].reverse(),
        assets: [...ASSETS].reverse(),
        providerVersions: { pubchem: "2026.05", string: "12.0", alphafold: "v4" },
      })
    );

    const checksum = manifestChecksum(first);
    expect(checksum).toMatch(/^[0-9a-f]{64}$/);
    expect(manifestChecksum(second)).toBe(checksum);
    expect(manifestChecksum(buildManifest(makeInput()))).toBe(checksum);
  });

  it("ignores object key insertion order", () => {
    const manifest = buildManifest(makeInput());
    const reordered = {
      ...manifest,
      project: {
        organism: manifest.project.organism,
        name: manifest.project.name,
        id: manifest.project.id,
      },
      scoring: {
        weights: {
          literature: manifest.scoring.weights.literature,
          network: manifest.scoring.weights.network,
          pathway: manifest.scoring.weights.pathway,
          expression: manifest.scoring.weights.expression,
        },
        description: manifest.scoring.description,
        name: manifest.scoring.name,
        version: manifest.scoring.version,
      },
    } satisfies ReportManifest;

    expect(manifestChecksum(reordered)).toBe(manifestChecksum(manifest));
  });

  it("changes when meaningful content changes", () => {
    const base = manifestChecksum(buildManifest(makeInput()));
    const renamed = manifestChecksum(
      buildManifest(
        makeInput({ project: { id: "proj_1", name: "Different", organism: "Homo sapiens" } })
      )
    );
    const later = manifestChecksum(
      buildManifest(makeInput({ now: new Date("2026-11-28T10:00:00.000Z") }))
    );

    expect(renamed).not.toBe(base);
    expect(later).not.toBe(base);
  });
});
