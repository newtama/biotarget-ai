import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical, Info } from "lucide-react";
import { EvidenceBadge, ResearchDisclaimer } from "@/components/research/evidence";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Methods & limitations",
  description:
    "The methods, provider versions, scoring rubric, data-type rules and limitations behind BioTarget AI.",
};

const toc = [
  ["scope", "Scope"],
  ["pipeline", "Pipeline"],
  ["data-types", "Data types"],
  ["scoring", "Scoring"],
  ["docking", "Docking"],
  ["ai", "AI use"],
  ["reproducibility", "Reproducibility"],
  ["sources", "Sources & licences"],
];

export default function MethodsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="max-w-3xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Methods &amp; limitations</p>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.03em] sm:text-[44px]">
          What this platform does — and what it refuses to claim.
        </h1>
        <p className="mt-4 text-[14px] leading-7 text-muted-foreground">
          BioTarget AI orchestrates established public resources and a docking engine. It does not
          create new biological knowledge by integration alone. The value is a coherent, inspectable
          workflow with provenance attached to every number.
        </p>
        <ResearchDisclaimer className="mt-5">
          Research use only. Computational predictions are exploratory. Docking scores are not
          experimental binding affinities or proof of inhibition. No clinical or therapeutic claim is
          made.
        </ResearchDisclaimer>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[200px_1fr]">
        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24 space-y-1">
            <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">On this page</p>
            {toc.map(([id, label]) => (
              <a key={id} href={`#${id}`} className="block rounded-sm px-2 py-1 text-[12px] text-muted-foreground hover:bg-muted hover:text-foreground">
                {label}
              </a>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-12">
          <section id="scope" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Scope</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border bg-card p-4">
                <p className="text-[11px] font-medium text-success">In scope</p>
                <ul className="mt-2 space-y-1.5 text-[11px] leading-5 text-muted-foreground">
                  <li>Curated gene lists and DEG tables with declared columns.</li>
                  <li>Identifier mapping with a human review step.</li>
                  <li>STRING association networks and Reactome over-representation.</li>
                  <li>Transparent, versioned target ranking with coverage.</li>
                  <li>RCSB structure discovery, chain selection and PubChem compounds.</li>
                  <li>AutoDock Vina docking in an isolated worker, with a redocking control.</li>
                  <li>HTML report and machine-readable manifest.</li>
                </ul>
              </div>
              <div className="rounded-md border bg-card p-4">
                <p className="text-[11px] font-medium text-destructive">Not in this release</p>
                <ul className="mt-2 space-y-1.5 text-[11px] leading-5 text-muted-foreground">
                  <li>Raw FASTQ alignment, quantification, variant calling or single-cell analysis.</li>
                  <li>DESeq2 on raw counts; only a validated raw-count workflow would permit it.</li>
                  <li>Live GEO accession import; the demo fixture is frozen and documented.</li>
                  <li>Batch screening of large libraries, molecular dynamics or ADMET prediction.</li>
                  <li>Clinical risk prediction, therapeutic recommendations or efficacy claims.</li>
                  <li>Autonomous publication writing or AI-triggered scientific jobs.</li>
                </ul>
              </div>
            </div>
          </section>

          <section id="pipeline" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Pipeline</h2>
            <ol className="mt-3 space-y-3">
              {[
                {
                  step: "1",
                  title: "Import and validate",
                  body: "CSV/TSV or pasted identifiers. Delimiter, headers, duplicates, blank rows and numeric columns are checked before import. Files get a SHA-256; nothing is analysed until the preview is confirmed.",
                  evidence: "observed" as const,
                },
                {
                  step: "2",
                  title: "Map identifiers",
                  body: "MyGene.info resolves symbols, Entrez, Ensembl or UniProt identifiers with exact-symbol, protein-coding preference. One-to-many and unresolved rows are kept, not silently dropped, and require a decision.",
                  evidence: "computed" as const,
                },
                {
                  step: "3",
                  title: "Network and pathways",
                  body: "STRING network at a chosen required score, with the release recorded. Reactome over-representation with the analysis token, submitted set and per-pathway hit genes stored.",
                  evidence: "observed" as const,
                },
                {
                  step: "4",
                  title: "Rank targets",
                  body: "A fixed rubric combines expression, pathway, network and literature evidence. Weights renormalise over available components; coverage is displayed and inserted into the report. The score is never called a probability.",
                  evidence: "computed" as const,
                },
                {
                  step: "5",
                  title: "Structure and compounds",
                  body: "RCSB metadata (method, resolution, organism, chains, ligands) and a stored PDB file hash. PubChem identity (CID, InChIKey, formula, SMILES) with duplicate detection.",
                  evidence: "observed" as const,
                },
                {
                  step: "6",
                  title: "Dock and inspect",
                  body: "Meeko/RDKit prepare the receptor and ligands; Vina runs in a worker with a stored box, seed and parameters. The best pose, scores, distance-based contacts and redocking RMSD are stored.",
                  evidence: "predicted" as const,
                },
              ].map((item) => (
                <li key={item.step} className="rounded-md border bg-card p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-sm border bg-muted/40 font-mono text-[10px]">{item.step}</span>
                    <p className="text-[13px] font-medium">{item.title}</p>
                    <EvidenceBadge kind={item.evidence} />
                  </div>
                  <p className="mt-2 text-[11px] leading-6 text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="data-types" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Data-type rules</h2>
            <p className="mt-2 text-[12px] leading-6 text-muted-foreground">
              A file containing numbers is not automatically an expression matrix. The application
              classifies the input and explains which methods are permitted.
            </p>
            <div className="mt-3 overflow-hidden rounded-md border">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Input</th>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Permitted here</th>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Blocked / warned</th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-card">
                  {[
                    ["Curated gene list", "Mapping, STRING, Reactome, literature, ranking", "No expression or significance inference"],
                    ["DEG table", "Declared log2FC and adjusted p-values after schema review", "No p-value recomputation"],
                    ["Raw counts", "Not accepted in v1", "DESeq2 is a v1.1 workflow"],
                    ["Processed matrix", "Not accepted in v1", "Normalisation cannot be assumed"],
                  ].map(([input, permitted, blocked]) => (
                    <tr key={input}>
                      <td className="px-3 py-2 font-medium">{input}</td>
                      <td className="px-3 py-2 text-muted-foreground">{permitted}</td>
                      <td className="px-3 py-2 text-muted-foreground">{blocked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="scoring" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Scoring rubric</h2>
            <p className="mt-2 text-[12px] leading-6 text-muted-foreground">
              Version <code className="rounded bg-muted px-1 font-mono text-[11px]">rubric-1.0.0</code>.
              Component scores are 0–100. The composite is the weighted mean over available
              components, so missing evidence reduces coverage rather than being imputed.
            </p>
            <div className="mt-3 overflow-hidden rounded-md border">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Component</th>
                    <th className="px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Weight</th>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Signal</th>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Caveat</th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-card">
                  {[
                    ["Expression", "35%", "|log2FC| and adjusted p-value", "Only when a suitable DEG table is supplied"],
                    ["Pathway", "25%", "Best FDR and number of enriched pathways", "Depends on background and mapping"],
                    ["Network", "20%", "Weighted STRING degree", "Hubs can be generic; centrality is not validity"],
                    ["Literature", "20%", "Europe PMC record count", "Reflects attention and reporting bias"],
                  ].map(([component, weight, signal, caveat]) => (
                    <tr key={component}>
                      <td className="px-3 py-2 font-medium">{component}</td>
                      <td className="px-3 py-2 text-right font-mono">{weight}</td>
                      <td className="px-3 py-2 text-muted-foreground">{signal}</td>
                      <td className="px-3 py-2 text-muted-foreground">{caveat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              Sensitivity is reported under equal, expression-heavy and network-heavy weights. A
              rank change is a signal to inspect, not a reason to choose a favourite.
            </p>
          </section>

          <section id="docking" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Docking</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {[
                ["Engine", "AutoDock Vina 1.2.7 in an isolated worker; Meeko 0.8 and RDKit prepare PDBQT files."],
                ["Receptor", "Selected chain only; waters and heteroatoms removed. Residues without a force-field template are reported."],
                ["Box", "Derived from a co-crystal ligand (padded, clamped) or defined manually. The box is stored and displayed."],
                ["Control", "The co-crystal ligand can be redocked. Symmetry-corrected RMSD is reported against the crystal pose (2 Å is a common benchmark, not a guarantee)."],
                ["Scores", "Vina scores in kcal/mol are scoring-function outputs. They are not Kd, IC50, Ki, or evidence of inhibition."],
                ["Contacts", "Distance-based annotation at 4.5 Å with element rules; protonation and bond order are not assigned."],
              ].map(([title, body]) => (
                <div key={title} className="rounded-md border bg-card p-4">
                  <p className="text-[11px] font-medium">{title}</p>
                  <p className="mt-1 text-[10px] leading-5 text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="ai" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">AI use</h2>
            <p className="mt-2 text-[12px] leading-6 text-muted-foreground">
              The research explainer is read-only and constrained to project artefacts. It cannot
              start jobs, change settings, or invent identifiers, PDB entries, scores or citations.
              Every factual claim must carry a citation to a stored run, record or source page; claims
              that cannot be verified are dropped before display. Uploaded text is treated as data,
              never as instructions. The model and prompt-template version are recorded with the run.
            </p>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              AI output is labelled <EvidenceBadge kind="ai" /> and is not evidence.
            </p>
          </section>

          <section id="reproducibility" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Reproducibility</h2>
            <p className="mt-2 text-[12px] leading-6 text-muted-foreground">
              Runs are immutable. Each stores its input hash, provider release, parameters, engine
              version, timestamps and output summary. The manifest adds file checksums and the scoring
              rubric. Re-running a job creates a new record; comparing records is how drift is found.
              CPU docking is stochastic, so equivalence is assessed within the stored seed and
              documented tolerance, not byte equality.
            </p>
          </section>

          <section id="sources" className="scroll-mt-24">
            <h2 className="text-[20px] font-semibold tracking-tight">Sources &amp; licences</h2>
            <ul className="mt-3 space-y-2 text-[12px]">
              {[
                ["STRING", "https://string-db.org/", "CC BY 4.0; association evidence, not binding."],
                ["Reactome", "https://reactome.org/", "CC0; over-representation and pathway content."],
                ["RCSB PDB", "https://www.rcsb.org/", "Entry-specific terms; attribution required."],
                ["PubChem", "https://pubchem.ncbi.nlm.nih.gov/", "Public chemical records; verify identity."],
                ["Europe PMC", "https://europepmc.org/", "Literature metadata and record counts."],
                ["AutoDock Vina", "https://vina.scripps.edu/", "Apache 2.0; cite Eberhardt et al. (2021)."],
                ["Meeko / RDKit", "https://github.com/forlilab/Meeko", "Open-source preparation and chemistry toolkit."],
              ].map(([name, url, note]) => (
                <li key={name} className="flex flex-wrap items-baseline gap-2">
                  <a href={url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                    {name} <ExternalLink className="inline size-2.5" aria-hidden />
                  </a>
                  <span className="text-[11px] text-muted-foreground">{note}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="rounded-md border bg-muted/30 p-5">
            <div className="flex items-start gap-3">
              <FlaskConical className="mt-0.5 size-4 text-primary" aria-hidden />
              <div>
                <p className="text-[12px] font-medium">Inspect the methods in practice</p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  The COX-2 case study shows every stage, including the result that the expected target
                  did not rank first.
                </p>
                <Button asChild size="sm" variant="outline" className="mt-3">
                  <Link href="/demo">Open the case study <ArrowRight className="ml-1.5 size-3.5" aria-hidden /></Link>
                </Button>
              </div>
            </div>
          </div>

          <p className="flex items-start gap-2 text-[10px] leading-5 text-muted-foreground">
            <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
            Provider APIs and releases change. The exact version used by a run is stored in its
            manifest; verify current terms and documentation before publication.
          </p>
        </div>
      </div>
    </div>
  );
}
