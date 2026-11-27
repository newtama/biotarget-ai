/**
 * Build the deterministic COX-2 demo fixture from live public sources.
 *
 * This is the reproducibility path for the seeded case study: run it, review
 * the provenance block, and commit the resulting JSON. The app never calls the
 * providers during the demo itself.
 *
 *   pnpm tsx scripts/build-demo-fixture.ts
 */
import { mkdir, readFile, writeFile, copyFile } from "fs/promises";
import { execFileSync } from "child_process";
import { dirname, join } from "path";
import { createHash } from "crypto";

const ROOT = process.cwd();
const OUT = join(ROOT, "src", "lib", "fixtures", "coX2-demo.json");
const PUBLIC_DEMO = join(ROOT, "public", "demo");
const DOCKING = join(ROOT, "workers", "docking");
const PYTHON = join(DOCKING, ".venv", "Scripts", "python.exe");
const UA = "BioTargetAI/1.0 (fixture builder; research prototype)";

const PANEL = [
  "PTGS2", "PTGS1", "PLA2G4A", "PTGES", "HPGD", "TNF", "IL6", "IL1B",
  "CXCL8", "CCL2", "NFKB1", "RELA", "STAT3", "JUN", "FOS", "MAPK1",
  "MAPK3", "MAPK14", "AKT1", "PIK3CA", "SRC", "EGFR", "NOS2", "VEGFA",
];

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: { "User-Agent": UA, Accept: "application/json", ...(init?.headers ?? {}) },
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) return (await response.json()) as T;
      lastError = `${response.status} ${url}: ${(await response.text()).slice(0, 200)}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
  throw new Error(lastError);
}

async function getText(url: string): Promise<string> {
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) return response.text();
      lastError = `${response.status} ${url}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
  throw new Error(lastError);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (true) {
        const index = next++;
        if (index >= items.length) return;
        results[index] = await fn(items[index] as T);
      }
    })
  );
  return results;
}

interface MyGeneHit {
  _id: string;
  symbol?: string;
  entrezgene?: number | string;
  type?: string;
  ensembl?: { gene?: string | string[] } | Array<{ gene?: string | string[] }>;
  uniprot?: { "Swiss-Prot"?: string | string[] };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function mapGenes() {
  return mapLimit(PANEL, 4, async (gene) => {
    const data = await getJson<{ hits: MyGeneHit[] }>(
      `https://mygene.info/v3/query?q=${encodeURIComponent(gene)}&scopes=symbol&fields=symbol,entrezgene,ensembl.gene,uniprot.Swiss-Prot,type&species=9606&size=10`
    );
    const allHits = data.hits ?? [];
    const exact = allHits.filter(
      (candidate) =>
        candidate.symbol?.toUpperCase() === gene.toUpperCase() &&
        (!candidate.type || candidate.type === "protein-coding")
    );
    const hits = exact.length > 0 ? exact : allHits;
    if (hits.length === 0) {
      return { input: gene, status: "unmapped", source: "MyGene.info" };
    }
    const hit = hits[0];
    if (!hit) {
      return { input: gene, status: "unmapped", source: "MyGene.info" };
    }
    const ensembl = Array.isArray(hit.ensembl)
      ? first(hit.ensembl[0]?.gene)
      : first(hit.ensembl?.gene);
    return {
      input: gene,
      symbol: hit.symbol?.toUpperCase() ?? gene,
      entrezId: hit.entrezgene ? String(hit.entrezgene) : undefined,
      ensemblId: ensembl,
      uniprotId: first(hit.uniprot?.["Swiss-Prot"]),
      status: hits.length > 1 ? "ambiguous" : "accepted",
      source: "MyGene.info",
      note: hits.length > 1 ? `${hits.length} candidate records` : undefined,
      alternatives: hits.slice(1, 4).map((h) => h.symbol).filter(Boolean),
    };
  });
}

interface StringEdgeRaw {
  preferredName_A: string;
  preferredName_B: string;
  score: number;
  nscore: number;
  fscore: number;
  pscore: number;
  ascore: number;
  escore: number;
  dscore: number;
  tscore: number;
}

async function stringNetwork() {
  const versionText = await getText("https://string-db.org/api/tsv/version");
  const version = versionText.trim().split(/\r?\n/).at(-1)?.split("\t")[0] ?? "unknown";
  const url = `https://string-db.org/api/json/network?identifiers=${encodeURIComponent(PANEL.join("\r"))}&species=9606&required_score=400&caller_identity=BioTargetAI`;
  const raw = await getJson<StringEdgeRaw[]>(url);
  const input = new Set(PANEL.map((gene) => gene.toUpperCase()));
  const nodes = new Map<string, { id: string; name: string; isInput: boolean }>();
  const edges = raw.map((edge) => {
    for (const name of [edge.preferredName_A, edge.preferredName_B]) {
      if (!nodes.has(name)) nodes.set(name, { id: name, name, isInput: input.has(name.toUpperCase()) });
    }
    return {
      source: edge.preferredName_A,
      target: edge.preferredName_B,
      score: edge.score,
      evidence: {
        neighborhood: edge.nscore,
        fusion: edge.fscore,
        cooccurrence: edge.pscore,
        coexpression: edge.ascore,
        experimental: edge.escore,
        database: edge.dscore,
        textmining: edge.tscore,
      },
    };
  });
  for (const gene of PANEL) {
    if (!nodes.has(gene)) nodes.set(gene, { id: gene, name: gene, isInput: true });
  }
  return { version, requiredScore: 400, nodes: [...nodes.values()], edges };
}

interface ReactomePathway {
  stId: string;
  name: string;
  entities: { total: number; found: number; pValue: number; fdr: number };
}

async function reactome() {
  let response: Response | null = null;
  let lastError = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    response = await fetch(
      "https://reactome.org/AnalysisService/identifiers/projection?pageSize=30&page=1&species=Homo%20sapiens",
      {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "text/plain" },
        body: PANEL.join("\n"),
        signal: AbortSignal.timeout(90_000),
      }
    );
    if (response.ok) break;
    lastError = `${response.status}`;
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
  if (!response || !response.ok) throw new Error(`Reactome ${lastError}`);
  const data = (await response.json()) as {
    summary: { token: string };
    pathways: ReactomePathway[];
    pathwaysFound: number;
    identifiersNotFound: number;
  };
  const token = data.summary.token;
  const pathways = await mapLimit(data.pathways.slice(0, 24), 3, async (pathway) => {
    let hitGenes: string[] = [];
    try {
      const found = await getJson<{ identifiers: Array<{ id: string }> }>(
        `https://reactome.org/AnalysisService/token/${encodeURIComponent(token)}/found/entities/${pathway.stId}`
      );
      hitGenes = found.identifiers.map((item) => item.id).filter(Boolean);
    } catch {
      hitGenes = [];
    }
    return {
      stId: pathway.stId,
      name: pathway.name,
      pValue: pathway.entities.pValue,
      adjustedPValue: pathway.entities.fdr,
      hitCount: pathway.entities.found,
      found: pathway.entities.found,
      total: pathway.entities.total,
      hitGenes,
      sourceUrl: `https://reactome.org/content/detail/${pathway.stId}`,
    };
  });
  return { token, pathwaysFound: data.pathwaysFound, notFound: data.identifiersNotFound, pathways };
}

async function literature() {
  return mapLimit(PANEL, 3, async (gene) => {
    const query = `"${gene}" AND (docking OR inhibitor OR "drug target" OR structure)`;
    const data = await getJson<{ hitCount: number }>(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=1`
    );
    return { gene, hitCount: data.hitCount ?? 0, query, retrievedAt: new Date().toISOString() };
  });
}

interface PolymerEntity {
  rcsb_polymer_entity_container_identifiers: { auth_asym_ids?: string[] };
  rcsb_polymer_entity: { pdbx_description?: string };
  rcsb_entity_source_organism?: Array<{ scientific_name?: string }>;
}

interface NonPolymerEntity {
  rcsb_nonpolymer_entity_container_identifiers: { nonpolymer_comp_id?: string; auth_asym_ids?: string[] };
  rcsb_nonpolymer_entity: { pdbx_description?: string };
}

interface EntryData {
  struct: { title: string };
  exptl: Array<{ method: string }>;
  rcsb_entry_info: { resolution_combined?: number[] };
  rcsb_entry_container_identifiers: {
    polymer_entity_ids?: string[];
    non_polymer_entity_ids?: string[];
  };
  rcsb_accession_info: { initial_release_date?: string };
}

async function structure() {
  const entry = await getJson<EntryData>("https://data.rcsb.org/rest/v1/core/entry/5KIR");
  const polymerIds = entry.rcsb_entry_container_identifiers.polymer_entity_ids ?? [];
  const entities = await mapLimit(polymerIds, 3, async (entityId) => {
    const entity = await getJson<PolymerEntity>(`https://data.rcsb.org/rest/v1/core/polymer_entity/5KIR/${entityId}`);
    return {
      entityId,
      description: entity.rcsb_polymer_entity?.pdbx_description,
      chainIds: entity.rcsb_polymer_entity_container_identifiers?.auth_asym_ids ?? [],
      organism: entity.rcsb_entity_source_organism?.[0]?.scientific_name,
    };
  });
  const nonPolymerIds = entry.rcsb_entry_container_identifiers.non_polymer_entity_ids ?? [];
  const ligands = await mapLimit(nonPolymerIds, 3, async (entityId) => {
    const entity = await getJson<NonPolymerEntity>(`https://data.rcsb.org/rest/v1/core/nonpolymer_entity/5KIR/${entityId}`);
    return {
      entityId,
      code: entity.rcsb_nonpolymer_entity_container_identifiers?.nonpolymer_comp_id ?? "UNK",
      name: entity.rcsb_nonpolymer_entity?.pdbx_description,
      chainIds: entity.rcsb_nonpolymer_entity_container_identifiers?.auth_asym_ids ?? [],
    };
  });
  return {
    pdbId: "5KIR",
    title: entry.struct.title,
    method: entry.exptl?.[0]?.method,
    resolution: entry.rcsb_entry_info?.resolution_combined?.[0],
    organism: entities[0]?.organism,
    releaseDate: entry.rcsb_accession_info?.initial_release_date,
    sourceUrl: "https://www.rcsb.org/structure/5KIR",
    entities,
    ligands,
    selectedEntityId: polymerIds[0],
    selectedChain: "A",
    controlLigand: "RCX",
    controlLigandName: "Rofecoxib",
  };
}

interface PubChemProperty {
  CID: number;
  Title?: string;
  MolecularFormula?: string;
  MolecularWeight?: string;
  CanonicalSMILES?: string;
  IsomericSMILES?: string;
  InChIKey?: string;
}

const COMPOUNDS = [
  { name: "curcumin", role: "exploratory", source: "Curcuma longa" },
  { name: "demethoxycurcumin", role: "exploratory", source: "Curcuma longa" },
  { name: "bisdemethoxycurcumin", role: "exploratory", source: "Curcuma longa" },
  { name: "xanthorrhizol", role: "exploratory", source: "Curcuma xanthorrhiza" },
  { name: "celecoxib", role: "reference", source: "Selective COX-2 inhibitor" },
  { name: "rofecoxib", role: "control", source: "Co-crystal ligand in 5KIR" },
];

async function compounds() {
  return mapLimit(COMPOUNDS, 3, async (compound) => {
    const data = await getJson<{ PropertyTable: { Properties: PubChemProperty[] } }>(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(compound.name)}/property/Title,MolecularFormula,MolecularWeight,CanonicalSMILES,IsomericSMILES,InChIKey/JSON`
    );
    const property = data.PropertyTable.Properties[0];
    if (!property) throw new Error(`No PubChem record for ${compound.name}`);
    return {
      ...compound,
      cid: String(property.CID),
      title: property.Title ?? compound.name,
      formula: property.MolecularFormula,
      molecularWeight: property.MolecularWeight ? Number(property.MolecularWeight) : undefined,
      canonicalSmiles: property.CanonicalSMILES,
      isomericSmiles: property.IsomericSMILES,
      inchikey: property.InChIKey,
      sourceUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${property.CID}`,
    };
  });
}

async function docking() {
  const read = async (path: string) => JSON.parse(await readFile(join(DOCKING, path), "utf8"));
  const redock = await read("data/run1/redock/result.json");
  const curcumin = await read("data/run1/curcumin/result.json");
  const rofecoxibInteractions = await read("data/run1/redock/interactions.json");
  const curcuminInteractions = await read("data/run1/curcumin/interactions.json");
  const rmsd = JSON.parse(
    execFileSync(
      PYTHON,
      [
        join(DOCKING, "rmsd.py"),
        "--reference-pdb", join(DOCKING, "data", "5kir.pdb"),
        "--chain", "A",
        "--residue", "RCX",
        "--template-sdf", join(DOCKING, "data", "rofecoxib.sdf"),
        "--pose-sdf", join(DOCKING, "data", "run1", "redock", "pose1.sdf"),
      ],
      { encoding: "utf8" }
    )
  );
  return {
    receptor: "5KIR chain A",
    box: redock.box,
    parameters: redock.parameters,
    engine: redock.engine,
    engineVersion: redock.engine_version,
    control: {
      compound: "rofecoxib",
      modes: redock.modes,
      interactions: rofecoxibInteractions.contacts,
      redockingRmsd: rmsd.rmsd_angstrom,
      rmsdMethod: rmsd.method,
    },
    curcumin: {
      compound: "curcumin",
      modes: curcumin.modes,
      interactions: curcuminInteractions.contacts,
    },
  };
}

async function main() {
  await mkdir(dirname(OUT), { recursive: true });
  await mkdir(PUBLIC_DEMO, { recursive: true });
  console.log("Mapping genes…");
  const mappings = await mapGenes();
  console.log("STRING network…");
  const network = await stringNetwork();
  console.log("Reactome enrichment…");
  const reactomeData = await reactome();
  console.log("Europe PMC literature…");
  const literatureCounts = await literature();
  console.log("RCSB structure…");
  const structureData = await structure();
  console.log("PubChem compounds…");
  const compoundRecords = await compounds();
  console.log("Reading verified docking artefacts…");
  const dockingData = await docking();

  for (const [name, source] of [
    ["5kir.pdb", join(DOCKING, "data", "5kir.pdb")],
    ["ligands/curcumin.sdf", join(DOCKING, "data", "curcumin.sdf")],
    ["ligands/rofecoxib.sdf", join(DOCKING, "data", "rofecoxib.sdf")],
    ["poses/curcumin.sdf", join(DOCKING, "data", "run1", "curcumin", "pose1.sdf")],
    ["poses/rofecoxib.sdf", join(DOCKING, "data", "run1", "redock", "pose1.sdf")],
  ] as const) {
    const target = join(PUBLIC_DEMO, name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }

  const panelText = PANEL.join("\n");
  const fixture = {
    schemaVersion: "biotarget.demo/1.0",
    generatedAt: new Date().toISOString(),
    input: {
      filename: "cox2-inflammation-panel.txt",
      sha256: createHash("sha256").update(panelText).digest("hex"),
      genes: PANEL,
      datasetType: "gene_list",
      description:
        "Curated inflammation and prostaglandin-pathway panel centred on PTGS2. This is a gene list, not a differential-expression result; no statistical significance is inferred.",
    },
    providers: {
      mygene: "MyGene.info",
      string: network.version,
      reactome: "Reactome Analysis Service",
      rcsb: "RCSB PDB Data API",
      pubchem: "PubChem PUG REST",
      europepmc: "Europe PMC REST",
      vina: dockingData.engineVersion,
    },
    mappings,
    network,
    reactome: reactomeData,
    literature: literatureCounts,
    structure: structureData,
    compounds: compoundRecords,
    docking: dockingData,
  };

  await writeFile(OUT, JSON.stringify(fixture, null, 2), "utf8");
  console.log(`Wrote ${OUT}`);
  console.log({
    genes: PANEL.length,
    edges: network.edges.length,
    nodes: network.nodes.length,
    pathways: reactomeData.pathways.length,
    compounds: compoundRecords.length,
    curcuminScore: dockingData.curcumin.modes[0]?.affinity_kcal_mol,
    controlScore: dockingData.control.modes[0]?.affinity_kcal_mol,
    redockingRmsd: dockingData.control.redockingRmsd,
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
