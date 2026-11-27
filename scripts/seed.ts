/**
 * Seed the public COX-2 case study from the frozen fixture.
 *
 * The fixture is produced by scripts/build-demo-fixture.ts from live public
 * sources. Seeding is idempotent: the existing demo project is removed and
 * rebuilt, never merged.
 *
 *   pnpm seed
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { createHash } from "crypto";

import { DEFAULT_SCORING } from "../src/lib/domain/types";
import { scoreTargets } from "../src/lib/science/scoring";
import { buildManifest, manifestChecksum } from "../src/lib/science/manifest";

try {
  const load = (process as NodeJS.Process & { loadEnvFile?: (path?: string) => void }).loadEnvFile;
  load?.();
} catch {
  // Environment may already be provided by the shell.
}

interface FixtureMapping {
  input: string;
  symbol?: string;
  entrezId?: string;
  ensemblId?: string;
  uniprotId?: string;
  status: "accepted" | "ambiguous" | "unmapped" | "excluded";
  source: string;
  note?: string;
  alternatives?: string[];
}

interface FixturePathway {
  stId: string;
  name: string;
  pValue: number;
  adjustedPValue: number;
  hitCount: number;
  found: number;
  total: number;
  hitGenes: string[];
  sourceUrl: string;
}

interface FixtureCompound {
  name: string;
  cid: string;
  title: string;
  role: "exploratory" | "reference" | "control";
  formula?: string;
  molecularWeight?: number;
  canonicalSmiles?: string;
  isomericSmiles?: string;
  inchikey?: string;
  sourceUrl: string;
}

interface FixtureMode {
  mode: number;
  affinity_kcal_mol: number;
  rmsd_lower_bound: number;
  rmsd_upper_bound: number;
}

interface FixtureInteraction {
  residue: string;
  chain: string;
  type: "hydrophobic" | "hydrogen_bond" | "pi_stacking" | "salt_bridge" | "polar_contact";
  distanceAngstrom: number;
  ligandAtom: string;
  proteinAtom: string;
}

function one<T>(rows: T[]): T {
  const row = rows[0];
  if (!row) throw new Error("Expected one inserted row");
  return row;
}

interface DemoFixture {  schemaVersion: string;
  generatedAt: string;
  input: { filename: string; sha256: string; genes: string[]; datasetType: string; description: string };
  providers: Record<string, string>;
  mappings: FixtureMapping[];
  network: {
    version: string;
    requiredScore: number;
    nodes: Array<{ id: string; name: string; isInput: boolean }>;
    edges: Array<{ source: string; target: string; score: number; evidence: Record<string, number> }>;
  };
  reactome: { token: string; pathwaysFound: number; notFound: number; pathways: FixturePathway[] };
  literature: Array<{ gene: string; hitCount: number; query: string; retrievedAt: string }>;
  structure: {
    pdbId: string;
    title: string;
    method: string;
    resolution: number;
    organism: string;
    sourceUrl: string;
    releaseDate: string;
    entities: Array<{ entityId: string; description?: string; chainIds: string[] }>;
    ligands: Array<{ entityId: string; code: string; name?: string; chainIds: string[] }>;
    selectedEntityId: string;
    selectedChain: string;
    controlLigand: string;
    controlLigandName: string;
  };
  compounds: FixtureCompound[];
  docking: {
    receptor: string;
    box: {
      center: { x: number; y: number; z: number };
      size: { x: number; y: number; z: number };
      source: { type: string; residue: string; chain: string; atom_count: number };
    };
    parameters: Record<string, number>;
    engine: string;
    engineVersion: string;
    control: { compound: string; modes: FixtureMode[]; interactions: FixtureInteraction[]; redockingRmsd: number; rmsdMethod: string };
    curcumin: { compound: string; modes: FixtureMode[]; interactions: FixtureInteraction[] };
  };
}

async function main() {
  const { db } = await import("../src/lib/db");
  const schema = await import("../src/lib/schema");
  const { and, eq } = await import("drizzle-orm");
  const { saveArtifact, saveJsonArtifact } = await import("../src/lib/artifacts");

  const fixture = JSON.parse(
    await readFile(join(process.cwd(), "src", "lib", "fixtures", "coX2-demo.json"), "utf8")
  ) as DemoFixture;

  const demoEmail = "demo@biotarget.ai";
  let demoUser = (await db.select().from(schema.user).where(eq(schema.user.email, demoEmail)).limit(1))[0];
  if (!demoUser) {
    demoUser = one(
      await db
        .insert(schema.user)
        .values({
          id: "biotarget-demo-user",
          name: "BioTarget Demo",
          email: demoEmail,
          emailVerified: true,
        })
        .returning()
    );
  }

  const existing = await db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, demoUser.id), eq(schema.projects.isDemo, true)));

  for (const project of existing) {
    await db.delete(schema.projects).where(eq(schema.projects.id, project.id));
  }

  const project = one(await db
    .insert(schema.projects)
    .values({
      ownerId: demoUser.id,
      name: "COX-2 natural compound exploration",
      slug: "cox-2-natural-compound-exploration",
      researchQuestion:
        "Can an evidence-traceable workflow prioritise COX-2 (PTGS2) and compare natural compounds for an exploratory structure-based analysis?",
      organismTaxid: 9606,
      organismName: "Homo sapiens",
      isDemo: true,
      disclaimerAcknowledged: true,
    })
    .returning());

  // Input asset
  const panelBuffer = Buffer.from(`${fixture.input.genes.join("\n")}\n`, "utf8");
  const panelArtifact = await saveArtifact(project.id, fixture.input.filename, panelBuffer);
  const panelAsset = one(await db
    .insert(schema.dataAssets)
    .values({
      projectId: project.id,
      assetType: "gene_list",
      filename: fixture.input.filename,
      storageKey: panelArtifact.key,
      sha256: panelArtifact.sha256,
      sizeBytes: panelArtifact.bytes,
      mimeType: "text/plain",
      sourceUri: "Curated inflammation and prostaglandin pathway panel; see Methods",
      sourceVersion: "panel-1.0",
      retrievalDate: new Date(fixture.generatedAt),
      schemaJson: { datasetType: fixture.input.datasetType, genes: fixture.input.genes.length },
      previewJson: {
        rows: fixture.input.genes.length,
        columns: ["gene_symbol"],
        sample: fixture.input.genes.slice(0, 8).map((gene) => [gene]),
      },
    })
    .returning());

  // Structure asset
  const pdbBuffer = await readFile(join(process.cwd(), "public", "demo", "5kir.pdb"));
  const pdbArtifact = await saveArtifact(project.id, "5kir.pdb", pdbBuffer);
  const structureAsset = one(await db
    .insert(schema.dataAssets)
    .values({
      projectId: project.id,
      assetType: "structure",
      filename: "5kir.pdb",
      storageKey: pdbArtifact.key,
      sha256: pdbArtifact.sha256,
      sizeBytes: pdbArtifact.bytes,
      mimeType: "chemical/x-pdb",
      sourceUri: fixture.structure.sourceUrl,
      sourceVersion: "RCSB",
      retrievalDate: new Date(fixture.generatedAt),
      schemaJson: { pdbId: fixture.structure.pdbId, chain: fixture.structure.selectedChain },
    })
    .returning());

  const now = new Date(fixture.generatedAt);
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

  const runBase = {
    projectId: project.id,
    inputHash: fixture.input.sha256,
    status: "succeeded" as const,
    finishedAt: minutesAgo(6),
  };

  const mappingRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "mapping",
      startedAt: minutesAgo(10),
      configJson: { namespace: "symbol", taxid: 9606, source: "MyGene.info" },
      toolVersionsJson: { mygene: "live", node: process.version },
      provenanceJson: [
        {
          provider: "MyGene.info",
          retrievedAt: fixture.generatedAt,
          sourceUrl: "https://mygene.info/",
          query: { namespace: "symbol", species: 9606 },
        },
      ],
      summaryJson: {
        accepted: fixture.mappings.filter((row) => row.status === "accepted").length,
        ambiguous: fixture.mappings.filter((row) => row.status === "ambiguous").length,
        unmapped: fixture.mappings.filter((row) => row.status === "unmapped").length,
      },
    })
    .returning());

  await db.insert(schema.geneMappings).values(
    fixture.mappings.map((row) => ({
      projectId: project.id,
      assetId: panelAsset.id,
      inputIdentifier: row.input,
      namespace: "symbol",
      normalizedSymbol: row.symbol,
      entrezId: row.entrezId,
      ensemblId: row.ensemblId,
      uniprotId: row.uniprotId,
      mappingStatus: row.status,
      source: row.source,
      sourceVersion: "MyGene.info",
      note: row.note,
    }))
  );

  const networkRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "network",
      startedAt: minutesAgo(9),
      configJson: { requiredScore: fixture.network.requiredScore, species: 9606, networkType: "functional" },
      toolVersionsJson: { string: fixture.network.version },
      provenanceJson: [
        {
          provider: "STRING",
          version: fixture.network.version,
          retrievedAt: fixture.generatedAt,
          sourceUrl: "https://string-db.org/",
          query: { identifiers: fixture.input.genes, required_score: fixture.network.requiredScore },
        },
      ],
      summaryJson: { nodes: fixture.network.nodes.length, edges: fixture.network.edges.length },
    })
    .returning());

  await db.insert(schema.networkNodes).values(
    fixture.network.nodes.map((node) => ({
      runId: networkRun.id,
      nodeId: node.id,
      preferredName: node.name,
      isInput: node.isInput,
    }))
  );

  await db.insert(schema.networkEdges).values(
    fixture.network.edges.map((edge) => ({
      runId: networkRun.id,
      sourceNode: edge.source,
      targetNode: edge.target,
      score: edge.score,
      evidenceJson: edge.evidence,
    }))
  );

  const pathwayRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "pathway",
      startedAt: minutesAgo(8),
      configJson: { method: "over-representation", pageSize: 30, species: 9606 },
      toolVersionsJson: { reactome: "current release", analysisToken: fixture.reactome.token },
      provenanceJson: [
        {
          provider: "Reactome Analysis Service",
          retrievedAt: fixture.generatedAt,
          sourceUrl: "https://reactome.org/AnalysisService/",
          query: { token: fixture.reactome.token, submitted: fixture.input.genes.length },
        },
      ],
      summaryJson: {
        pathwaysFound: fixture.reactome.pathwaysFound,
        identifiersNotFound: fixture.reactome.notFound,
      },
    })
    .returning());

  await db.insert(schema.pathwayResults).values(
    fixture.reactome.pathways.map((pathway) => ({
      runId: pathwayRun.id,
      pathwayId: pathway.stId,
      name: pathway.name,
      pValue: pathway.pValue,
      adjustedPValue: pathway.adjustedPValue,
      hitCount: pathway.hitCount,
      found: pathway.found,
      hitGenesJson: pathway.hitGenes,
      sourceUrl: pathway.sourceUrl,
      provenanceJson: {
        provider: "Reactome Analysis Service",
        retrievedAt: fixture.generatedAt,
        sourceUrl: pathway.sourceUrl,
        query: { token: fixture.reactome.token },
      },
    }))
  );

  const literatureRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "literature",
      startedAt: minutesAgo(7),
      configJson: {
        source: "Europe PMC",
        queryTemplate: '"GENE" AND (docking OR inhibitor OR "drug target" OR structure)',
      },
      toolVersionsJson: { europepmc: "REST" },
      provenanceJson: [
        {
          provider: "Europe PMC",
          retrievedAt: fixture.generatedAt,
          sourceUrl: "https://europepmc.org/",
          query: { genes: fixture.input.genes.length },
        },
      ],
      summaryJson: { genes: fixture.literature.length },
    })
    .returning());

  await db.insert(schema.literatureCounts).values(
    fixture.literature.map((row) => ({
      runId: literatureRun.id,
      gene: row.gene,
      hitCount: row.hitCount,
      query: row.query,
      retrievedAt: new Date(row.retrievedAt),
    }))
  );

  // Ranking inputs
  const mappedGenes = [
    ...new Set(
      fixture.mappings
        .filter((row) => row.symbol && row.status !== "unmapped")
        .map((row) => row.symbol as string)
    ),
  ];
  const geneSet = new Set(mappedGenes);

  const pathwayHits = new Map<string, { bestFdr: number; pathwayCount: number }>();
  for (const pathway of fixture.reactome.pathways) {
    for (const gene of pathway.hitGenes) {
      if (!geneSet.has(gene)) continue;
      const current = pathwayHits.get(gene);
      if (!current) pathwayHits.set(gene, { bestFdr: pathway.adjustedPValue, pathwayCount: 1 });
      else {
        current.bestFdr = Math.min(current.bestFdr, pathway.adjustedPValue);
        current.pathwayCount += 1;
      }
    }
  }

  const degree = new Map<string, number>();
  const weighted = new Map<string, number>();
  let maxWeighted = 0;
  for (const edge of fixture.network.edges) {
    for (const gene of [edge.source, edge.target]) {
      if (!geneSet.has(gene)) continue;
      degree.set(gene, (degree.get(gene) ?? 0) + 1);
      weighted.set(gene, (weighted.get(gene) ?? 0) + edge.score);
      maxWeighted = Math.max(maxWeighted, weighted.get(gene) ?? 0);
    }
  }
  const networkMap = new Map(
    [...degree.entries()].map(([gene, value]) => [
      gene,
      {
        degree: value,
        weightedDegree: weighted.get(gene) ?? 0,
        maxWeightedDegree: maxWeighted,
      },
    ])
  );

  const maxLiterature = Math.max(1, ...fixture.literature.map((row) => row.hitCount));
  const literatureMap = new Map(
    fixture.literature.map((row) => [row.gene, { hitCount: row.hitCount, maxHitCount: maxLiterature }])
  );

  const ranked = scoreTargets({
    genes: mappedGenes,
    pathwayHits,
    network: networkMap,
    literature: literatureMap,
  });

  const rankingRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "ranking",
      startedAt: minutesAgo(5),
      configJson: { scoring: DEFAULT_SCORING, componentsAvailable: ["pathway", "network", "literature"] },
      toolVersionsJson: { rubric: DEFAULT_SCORING.version },
      summaryJson: {
        targets: ranked.length,
        topTarget: ranked[0]?.gene,
        coverage: ranked[0]?.evidenceCoverage,
      },
    })
    .returning());

  const entrezBySymbol = new Map(fixture.mappings.filter((row) => row.symbol).map((row) => [row.symbol as string, row.entrezId]));
  await db.insert(schema.targetRankings).values(
    ranked.map((target) => ({
      runId: rankingRun.id,
      geneSymbol: target.gene,
      entrezId: entrezBySymbol.get(target.gene),
      componentScoresJson: target.componentScores,
      totalScore: target.totalScore,
      evidenceCoverage: target.evidenceCoverage,
      rank: target.rank,
      warningsJson: target.warnings,
      sensitivityJson: target.sensitivity,
    }))
  );

  // Structure
  const structure = one(await db
    .insert(schema.proteinStructures)
    .values({
      projectId: project.id,
      pdbId: fixture.structure.pdbId,
      title: fixture.structure.title,
      method: fixture.structure.method,
      resolution: fixture.structure.resolution,
      organism: fixture.structure.organism,
      entityId: fixture.structure.selectedEntityId,
      chainId: fixture.structure.selectedChain,
      ligandCodesJson: fixture.structure.ligands.map((ligand) => ligand.code),
      source: "rcsb",
      sourceUrl: fixture.structure.sourceUrl,
      retrievalDate: new Date(fixture.generatedAt),
      storageKey: structureAsset.storageKey,
      sha256: structureAsset.sha256,
      prepJson: {
        selectedChain: fixture.structure.selectedChain,
        removedHeteroAtoms: true,
        boxSource: "co_crystal_ligand",
        controlLigand: fixture.structure.controlLigand,
      },
      warningsJson: [
        "Residues A:168 and A:169 were ignored during preparation because no Meeko force-field template matched.",
        "The selected chain is A of a homodimer; chain B was removed before docking.",
      ],
    })
    .returning());

  // Compounds
  const insertedCompounds: Array<{ id: string; name: string; isControl: boolean }> = [];
  for (const compound of fixture.compounds) {
    const row = one(await db
      .insert(schema.compounds)
      .values({
        projectId: project.id,
        source: "pubchem",
        sourceId: compound.cid,
        name: compound.title,
        inchikey: compound.inchikey,
        isomericSmiles: compound.isomericSmiles,
        formula: compound.formula,
        molecularWeight: compound.molecularWeight,
        propertiesJson: {
          canonicalSmiles: compound.canonicalSmiles,
          role: compound.role,
          sourceUrl: compound.sourceUrl,
        },
        isControl: compound.role !== "exploratory",
        controlType:
          compound.role === "control"
            ? "co-crystal redocking control"
            : compound.role === "reference"
              ? "reference inhibitor"
              : null,
        note:
          compound.name === "curcumin"
            ? "Curcumin is a known assay-interference (PAINS) compound; docking does not address that liability."
            : undefined,
      })
      .returning());
    insertedCompounds.push({ id: row.id, name: compound.name, isControl: row.isControl });
  }

  const compoundId = (name: string) => insertedCompounds.find((row) => row.name === name)?.id;
  const controlId = compoundId("rofecoxib");
  const curcuminId = compoundId("curcumin");
  if (!controlId || !curcuminId) throw new Error("Control or curcumin compound missing");

  const dockingRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "docking",
      startedAt: minutesAgo(4),
      configJson: {
        engine: fixture.docking.engine,
        engineVersion: fixture.docking.engineVersion,
        parameters: fixture.docking.parameters,
        box: fixture.docking.box,
      },
      toolVersionsJson: { vina: fixture.docking.engineVersion, meeko: "0.8.0", rdkit: "2026.9.2" },
      provenanceJson: [
        {
          provider: "AutoDock Vina",
          version: fixture.docking.engineVersion,
          retrievedAt: fixture.generatedAt,
          sourceUrl: "https://vina.scripps.edu/",
          query: { receptor: fixture.docking.receptor, ...fixture.docking.parameters },
        },
      ],
      summaryJson: {
        compounds: 2,
        control: "rofecoxib",
        redockingRmsd: fixture.docking.control.redockingRmsd,
      },
    })
    .returning());

  const dockingJob = one(await db
    .insert(schema.dockingJobs)
    .values({
      projectId: project.id,
      structureId: structure.id,
      status: "succeeded",
      engine: fixture.docking.engine,
      engineVersion: fixture.docking.engineVersion,
      parametersJson: fixture.docking.parameters,
      boxJson: {
        center: fixture.docking.box.center,
        size: fixture.docking.box.size,
        source: {
          type: "co_crystal_ligand",
          residue: fixture.docking.box.source.residue,
          chain: fixture.docking.box.source.chain,
          atomCount: fixture.docking.box.source.atom_count,
        },
      },
      seed: fixture.docking.parameters.seed ?? 42,
      compoundCount: 2,
      warningJson: [
        "Redocking used the co-crystal ligand (rofecoxib) as a control; scores are comparable only within this receptor preparation and search box.",
      ],
      startedAt: minutesAgo(4),
      finishedAt: minutesAgo(2),
    })
    .returning());

  const insertResults = async (
    compound: string,
    results: FixtureMode[],
    interactions: FixtureInteraction[],
    poseKey: string | null,
    referenceRmsd?: number
  ) => {
    const id = compoundId(compound);
    if (!id) return;
    const dockingModes = results.map((mode) => ({
      mode: mode.mode,
      affinityKcalMol: mode.affinity_kcal_mol,
      rmsdLowerBound: mode.rmsd_lower_bound,
      rmsdUpperBound: mode.rmsd_upper_bound,
    }));
    await db.insert(schema.dockingResults).values(
      results.map((mode) => ({
        jobId: dockingJob.id,
        compoundId: id,
        poseIndex: mode.mode,
        affinity: mode.affinity_kcal_mol,
        rmsdLowerBound: mode.rmsd_lower_bound,
        rmsdUpperBound: mode.rmsd_upper_bound,
        poseStorageKey: mode.mode === 1 ? poseKey : null,
        interactionsJson: mode.mode === 1 ? interactions : null,
        modesJson: mode.mode === 1 ? dockingModes : null,
        referenceRmsd: mode.mode === 1 && referenceRmsd !== undefined ? referenceRmsd : null,
        rmsdMethod: mode.mode === 1 && referenceRmsd !== undefined ? fixture.docking.control.rmsdMethod : null,
      }))
    );
  };

  await insertResults(
    "rofecoxib",
    fixture.docking.control.modes,
    fixture.docking.control.interactions,
    "public:demo/poses/rofecoxib.sdf",
    fixture.docking.control.redockingRmsd
  );
  await insertResults(
    "curcumin",
    fixture.docking.curcumin.modes,
    fixture.docking.curcumin.interactions,
    "public:demo/poses/curcumin.sdf"
  );

  // Report + manifest
  const reportRun = one(await db
    .insert(schema.analysisRuns)
    .values({
      ...runBase,
      runType: "report",
      startedAt: minutesAgo(1),
      configJson: { format: "html", includeManifest: true },
      toolVersionsJson: { manifest: "biotarget.manifest/1.0" },
    })
    .returning());

  const runEntry = (run: typeof mappingRun) => ({
    id: run.id,
    type: run.runType,
    status: run.status,
    ...(run.inputHash ? { inputHash: run.inputHash } : {}),
    ...(run.configJson ? { config: run.configJson } : {}),
    ...(run.toolVersionsJson ? { toolVersions: run.toolVersionsJson } : {}),
    ...(run.startedAt ? { startedAt: run.startedAt.toISOString() } : {}),
    ...(run.finishedAt ? { finishedAt: run.finishedAt.toISOString() } : {}),
  });

  const manifest = buildManifest({
    project: { id: project.id, name: project.name, organism: project.organismName },
    runs: [
      runEntry(mappingRun),
      runEntry(networkRun),
      runEntry(pathwayRun),
      runEntry(literatureRun),
      runEntry(rankingRun),
      runEntry(dockingRun),
      runEntry(reportRun),
    ],
    assets: [
      {
        id: panelAsset.id,
        filename: panelAsset.filename,
        sha256: panelAsset.sha256,
        bytes: panelAsset.sizeBytes,
        ...(panelAsset.sourceUri ? { sourceUri: panelAsset.sourceUri } : {}),
      },
      {
        id: structureAsset.id,
        filename: structureAsset.filename,
        sha256: structureAsset.sha256,
        bytes: structureAsset.sizeBytes,
        ...(structureAsset.sourceUri ? { sourceUri: structureAsset.sourceUri } : {}),
      },
    ],
    providerVersions: fixture.providers,
    scoring: DEFAULT_SCORING,
    appVersion: "biotarget-ai/1.0.0",
    now,
  });

  const manifestArtifact = await saveJsonArtifact(project.id, "manifest.json", manifest);
  await db.insert(schema.reports).values({
    projectId: project.id,
    runId: reportRun.id,
    format: "html",
    storageKey: manifestArtifact.key,
    manifestJson: manifest,
  });

  await db
    .update(schema.analysisRuns)
    .set({ summaryJson: { manifestChecksum: manifestChecksum(manifest) } })
    .where(eq(schema.analysisRuns.id, reportRun.id));

  // A public copy of the manifest, so the read-only case study can download it.
  await mkdir(join(process.cwd(), "public", "demo"), { recursive: true });
  await writeFile(
    join(process.cwd(), "public", "demo", "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  await writeFile(
    join(process.cwd(), "public", "demo", "panel.txt"),
    `${fixture.input.genes.join("\n")}\n`,
    "utf8"
  );

  // Audit trail
  const auditRows = [
    ["project.created", "project", project.id],
    ["data.imported", "data_asset", panelAsset.id],
    ["mapping.completed", "analysis_run", mappingRun.id],
    ["network.completed", "analysis_run", networkRun.id],
    ["pathway.completed", "analysis_run", pathwayRun.id],
    ["ranking.completed", "analysis_run", rankingRun.id],
    ["structure.selected", "protein_structure", structure.id],
    ["docking.completed", "docking_job", dockingJob.id],
    ["report.generated", "analysis_run", reportRun.id],
  ] as const;
  await db.insert(schema.auditEvents).values(
    auditRows.map(([action, objectType, objectId]) => ({
      actorId: demoUser.id,
      projectId: project.id,
      action,
      objectType,
      objectId,
      metadataJson: { source: "seed" },
    }))
  );

  const top = ranked.slice(0, 5).map((target) => `${target.rank}. ${target.gene} ${target.totalScore}`);
  console.log({
    projectId: project.id,
    slug: project.slug,
    genes: mappedGenes.length,
    edges: fixture.network.edges.length,
    pathways: fixture.reactome.pathways.length,
    compounds: insertedCompounds.length,
    top,
    manifest: manifestChecksum(manifest).slice(0, 16),
    panelSha: createHash("sha256").update(panelBuffer).digest("hex").slice(0, 12),
  });
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });


