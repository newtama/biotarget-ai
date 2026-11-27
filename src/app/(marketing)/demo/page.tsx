import Link from "next/link";
import { eq, desc } from "drizzle-orm";
import {
  ArrowRight,
  Download,
  ExternalLink,
  FileJson,
} from "lucide-react";
import { EvidenceBadge, ResearchDisclaimer, SourceRef, StatusChip } from "@/components/research/evidence";
import { MolViewer } from "@/components/research/mol-viewer";
import { NetworkGraph } from "@/components/research/network-graph";
import { Button } from "@/components/ui/button";
import { getDemoProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { DEFAULT_SCORING } from "@/lib/domain/types";
import { formatDate, formatNumber, formatPValue, formatPercent, formatScore } from "@/lib/format";
import { getCompounds, getDockingJob, getDockingJobs, getNetwork, getPathways, getRanking, getStructures } from "@/lib/queries";
import { reports } from "@/lib/schema";
import { manifestChecksum } from "@/lib/science/manifest";

export const metadata = {
  title: "COX-2 case study",
  description:
    "A reproducible, evidence-traceable COX-2 case study: gene panel, STRING network, Reactome pathways, target ranking, 5KIR, PubChem compounds and a verified AutoDock Vina redocking control.",
};

export const dynamic = "force-dynamic";

const sections = [
  ["input", "Input"],
  ["evidence", "Evidence"],
  ["ranking", "Ranking"],
  ["structure", "Structure"],
  ["compounds", "Compounds"],
  ["docking", "Docking"],
  ["manifest", "Manifest"],
];

export default async function DemoPage() {
  const project = await getDemoProject();
  if (!project) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold">The case study has not been seeded</h1>
        <p className="mt-2 text-[13px] text-muted-foreground">
          Run <code className="rounded bg-muted px-1.5 py-0.5 font-mono">pnpm seed</code> to build
          the read-only COX-2 project from the frozen public-data fixture.
        </p>
      </div>
    );
  }

  const [network, pathways, ranking, structures, compounds, jobs] = await Promise.all([
    getNetwork(project.id),
    getPathways(project.id),
    getRanking(project.id),
    getStructures(project.id),
    getCompounds(project.id),
    getDockingJobs(project.id),
  ]);
  const job = jobs.find((row) => row.status === "succeeded") ?? jobs[0];
  const docking = job ? await getDockingJob(project.id, job.id) : null;
  const [report] = await db
    .select()
    .from(reports)
    .where(eq(reports.projectId, project.id))
    .orderBy(desc(reports.createdAt))
    .limit(1);

  const structure = structures[0];
  const grouped = new Map<string, { compound: string; best: number; modes: number; rmsd: number | null; resultId: string | null }>();
  for (const row of docking?.results ?? []) {
    const current = grouped.get(row.compound.id);
    if (!current) {
      grouped.set(row.compound.id, {
        compound: row.compound.name,
        best: row.result.affinity,
        modes: 1,
        rmsd: row.result.referenceRmsd ?? null,
        resultId: row.result.poseStorageKey ? row.result.id : null,
      });
    } else {
      current.best = Math.min(current.best, row.result.affinity);
      current.modes += 1;
      if (row.result.referenceRmsd !== null) current.rmsd = row.result.referenceRmsd;
      if (!current.resultId && row.result.poseStorageKey) current.resultId = row.result.id;
    }
  }
  const docked = [...grouped.values()].sort((a, b) => a.best - b.best);
  const curcumin = docked.find((row) => row.compound.toLowerCase() === "curcumin");
  const control = docked.find((row) => row.compound.toLowerCase() === "rofecoxib");
  const curcuminRow = curcumin?.resultId
    ? docking?.results.find((row) => row.result.id === curcumin.resultId)
    : undefined;
  const ptgs2 = ranking?.targets.find((target) => target.geneSymbol === "PTGS2");
  const topTarget = ranking?.targets[0];
  const checksum = report?.manifestJson ? manifestChecksum(report.manifestJson) : null;
  const posable = curcumin?.resultId ? `/demo/poses/curcumin.sdf` : null;

  return (
    <div>
      {/* Hero */}
      <section className="border-b bg-muted/20">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div>
              <p className="inline-flex items-center gap-2 rounded-sm border bg-background px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-success" aria-hidden />
                Read-only case study · real outputs
              </p>
              <h1 className="mt-4 max-w-2xl text-[36px] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[48px]">
                COX-2, from a gene panel to a docking control.
              </h1>
              <p className="mt-4 max-w-2xl text-[14px] leading-7 text-muted-foreground">
                {project.researchQuestion}
              </p>
              <p className="mt-3 max-w-2xl text-[12px] leading-6 text-muted-foreground">
                The rubric ranks <strong className="font-medium text-foreground">TNF</strong> first,
                not PTGS2. The case study keeps that result and records why a researcher may still
                inspect COX-2 — instead of tuning the weights until the expected target wins.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="#docking">
                    Inspect the docking <ArrowRight className="ml-1.5 size-4" aria-hidden />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <a href="/demo/manifest.json" download>
                    <Download className="mr-1.5 size-4" aria-hidden /> Manifest JSON
                  </a>
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/register">Start your own project</Link>
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
              {[
                ["24", "identifiers mapped"],
                [String(network?.edges.length ?? 0), "STRING edges"],
                [String(pathways?.pathways.length ?? 0), "enriched pathways"],
                [String(compounds.length), "compounds curated"],
                [String(docked.reduce((sum, row) => sum + row.modes, 0)), "docking poses"],
                [control?.rmsd ? `${formatNumber(control.rmsd, 2)} Å` : "—", "redocking RMSD"],
              ].map(([value, label]) => (
                <div key={label} className="bg-card p-4">
                  <p className="font-mono text-xl font-medium tabular-nums">{value}</p>
                  <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
                    {label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section nav */}
      <nav aria-label="Case study sections" className="sticky top-[88px] z-30 border-b bg-background/90 backdrop-blur md:top-14">
        <div className="scrollbar-thin mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
          {sections.map(([id, label], index) => (
            <a
              key={id}
              href={`#${id}`}
              className="shrink-0 border-b-2 border-transparent px-2.5 py-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:border-primary hover:text-foreground"
            >
              {String(index + 1).padStart(2, "0")} · {label}
            </a>
          ))}
        </div>
      </nav>

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-12 sm:px-6 lg:py-16">
        {/* Input */}
        <section id="input" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="01 · Input" title="A declared dataset, not an inferred one">
            This case starts from a curated inflammation and prostaglandin pathway panel. It is a
            gene list, so no differential expression or statistical significance is inferred.
          </SectionTitle>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
            <div className="rounded-md border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] text-muted-foreground">gene panel</span>
                <EvidenceBadge kind="observed" />
                <StatusChip status="succeeded" />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(ranking?.targets ?? []).map((target) => (
                  <span key={target.geneSymbol} className="rounded-sm border bg-muted/40 px-1.5 py-0.5 font-mono text-[9px]">
                    {target.geneSymbol}
                  </span>
                ))}
              </div>
              <p className="mt-3 font-mono text-[9px] leading-5 text-muted-foreground">
                24 identifiers · MyGene.info mapping · all accepted · organism 9606 · curated list
              </p>
            </div>
            <div className="rounded-md border bg-muted/30 p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Why this matters</p>
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                A list cannot tell you what is differentially expressed. The app says so, blocks
                expression scoring, and reports evidence coverage of 65% rather than hiding the gap.
              </p>
            </div>
          </div>
        </section>

        {/* Evidence */}
        <section id="evidence" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="02 · Evidence" title="Association, enrichment, attention">
            STRING supplies association evidence, Reactome supplies over-representation, and Europe
            PMC supplies a publication count. Each is labelled and stored with its release.
          </SectionTitle>
          <div className="mt-5 grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
            <div className="rounded-md border bg-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[12px] font-medium">STRING association network</p>
                <SourceRef
                  label={`STRING ${network?.run.provenanceJson?.[0]?.version ?? "12.5"}`}
                  provider="STRING"
                  version={network?.run.provenanceJson?.[0]?.version}
                  retrievedAt={formatDate(network?.run.startedAt)}
                  sourceUrl="https://string-db.org/"
                  detail={`Required score ${String((network?.run.configJson as { requiredScore?: number } | null)?.requiredScore ?? 400)}/1000.`}
                />
              </div>
              {network ? (
                <NetworkGraph
                  nodes={network.nodes.map((node) => ({ id: node.nodeId, name: node.preferredName, isInput: node.isInput }))}
                  edges={network.edges.map((edge) => ({ source: edge.sourceNode, target: edge.targetNode, score: edge.score }))}
                  height={430}
                />
              ) : (
                <p className="p-8 text-center text-[11px] text-muted-foreground">Network unavailable.</p>
              )}
              <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
                Edges are protein associations, not direct physical binding. Input genes are filled;
                neighbours are outlined.
              </p>
            </div>
            <div className="space-y-4">
              <div className="rounded-md border bg-card">
                <div className="border-b px-4 py-2.5">
                  <p className="text-[12px] font-medium">Top Reactome pathways</p>
                  <p className="font-mono text-[9px] text-muted-foreground">FDR-adjusted over-representation</p>
                </div>
                <ol className="divide-y">
                  {pathways?.pathways.slice(0, 6).map((pathway) => (
                    <li key={pathway.id} className="px-4 py-2">
                      <a href={pathway.sourceUrl ?? "#"} target="_blank" rel="noreferrer" className="line-clamp-2 text-[11px] leading-5 hover:text-primary">
                        {pathway.name}
                      </a>
                      <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                        FDR {formatPValue(pathway.adjustedPValue)} · {pathway.hitCount} hits
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="rounded-md border bg-muted/30 p-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Evidence coverage</p>
                <p className="mt-1 font-mono text-2xl tabular-nums">{formatPercent(ptgs2?.evidenceCoverage ?? 0)}</p>
                <p className="mt-1 text-[10px] leading-5 text-muted-foreground">
                  Expression is unavailable for a curated list. Pathway, network and literature
                  weights renormalise; the missing 35% stays visible.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Ranking */}
        <section id="ranking" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="03 · Ranking" title="The expected target does not win">
            A transparent, versioned rubric — {DEFAULT_SCORING.version}. The result is not a
            probability, and the app refuses to call it one.
          </SectionTitle>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.5fr_0.8fr]">
            <div className="overflow-hidden rounded-md border">
              <table className="w-full text-[12px]">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="w-10 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">#</th>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Gene</th>
                    <th className="px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Score</th>
                    <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Components</th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-card">
                  {ranking?.targets.slice(0, 10).map((target) => {
                    const scores = target.componentScoresJson ?? {};
                    return (
                      <tr key={target.id} className={target.geneSymbol === "PTGS2" ? "bg-primary/5" : ""}>
                        <td className="px-3 py-2 font-mono text-[10px] text-muted-foreground">{target.rank}</td>
                        <td className="px-3 py-2 font-mono font-medium">{target.geneSymbol}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatScore(target.totalScore)}</td>
                        <td className="hidden px-3 py-2 sm:table-cell">
                          <div className="flex max-w-48 items-center gap-2">
                            <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                              {[
                                ["pathway", "bg-chart-1"],
                                ["network", "bg-chart-3"],
                                ["literature", "bg-chart-2"],
                              ].map(([key, color]) => {
                                const value = scores[key as keyof typeof scores];
                                if (value === undefined) return null;
                                return <span key={key} className={color} style={{ width: `${value}%` }} />;
                              })}
                            </div>
                            <span className="font-mono text-[9px] text-muted-foreground">3/4</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="rounded-md border border-primary/25 bg-primary/4 p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-primary">The honest result</p>
              <p className="mt-2 text-[13px] font-medium">
                PTGS2 ranks {ptgs2?.rank ?? "—"} with a score of {formatScore(ptgs2?.totalScore)}.
              </p>
              <p className="mt-2 text-[11px] leading-6 text-muted-foreground">
                TNF, IL6 and JUN carry more pathway, network and literature evidence on this panel.
                The research question is about COX-2, so the next step is a human decision: inspect
                the structure and dock a compound panel, while recording that the target was chosen
                for the question, not because it topped the rubric.
              </p>
              <p className="mt-3 font-mono text-[9px] text-muted-foreground">
                top: {topTarget?.geneSymbol} · {formatScore(topTarget?.totalScore)}
              </p>
            </div>
          </div>
        </section>

        {/* Structure */}
        <section id="structure" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="04 · Structure" title="5KIR, chain A, with its co-crystal ligand">
            Experimental structure selection records method, resolution, chain, ligands, retrieval
            date and file hash. The co-crystal ligand defines the search box.
          </SectionTitle>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
            <div className="rounded-md border bg-card p-3">
              {structure ? (
                <MolViewer
                  pdbUrl="/demo/5kir.pdb"
                  ligandCode={structure.ligandCodesJson?.find((code) => !["NAG", "GOL", "PO4", "NH4", "COH"].includes(code)) ?? null}
                  box={job?.boxJson ?? null}
                  height={460}
                  ariaLabel="5KIR COX-2 structure with rofecoxib"
                />
              ) : (
                <p className="p-10 text-center text-[11px] text-muted-foreground">Structure unavailable.</p>
              )}
            </div>
            <div className="space-y-3 rounded-md border bg-card p-4">
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-semibold">{structure?.pdbId}</span>
                <EvidenceBadge kind="observed" />
              </div>
              <p className="text-[12px] leading-5">{structure?.title}</p>
              <dl className="space-y-1.5 text-[10px]">
                {[
                  ["Method", structure?.method],
                  ["Resolution", structure?.resolution ? `${formatNumber(structure.resolution, 2)} Å` : "—"],
                  ["Organism", structure?.organism],
                  ["Chain", structure?.chainId],
                  ["Ligands", structure?.ligandCodesJson?.join(", ")],
                  ["Retrieved", formatDate(structure?.retrievalDate)],
                  ["SHA-256", structure?.sha256?.slice(0, 16)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="max-w-[60%] truncate text-right font-mono" title={String(value ?? "")}>{value ?? "—"}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-[9px] leading-4 text-muted-foreground">
                Rofecoxib (RCX) is the co-crystal ligand; the teal box is derived from its coordinates.
              </p>
              <a href="https://www.rcsb.org/structure/5KIR" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-primary">
                RCSB entry <ExternalLink className="size-2.5" aria-hidden />
              </a>
            </div>
          </div>
        </section>

        {/* Compounds */}
        <section id="compounds" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="05 · Compounds" title="Identity before docking">
            PubChem records are stored with CID, InChIKey, formula and source URL. Duplicate
            InChIKeys are flagged; the co-crystal ligand is marked as the redocking control.
          </SectionTitle>
          <div className="mt-5 overflow-hidden rounded-md border">
            <table className="w-full text-[11px]">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Compound</th>
                  <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">CID</th>
                  <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Formula</th>
                  <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">InChIKey</th>
                  <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y bg-card">
                {compounds.map((compound) => (
                  <tr key={compound.id}>
                    <td className="px-3 py-2">{compound.name}</td>
                    <td className="px-3 py-2 font-mono text-[10px]">{compound.sourceId}</td>
                    <td className="hidden px-3 py-2 font-mono text-[10px] sm:table-cell">{compound.formula ?? "—"}</td>
                    <td className="hidden px-3 py-2 font-mono text-[9px] text-muted-foreground md:table-cell">{compound.inchikey}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider ${compound.isControl ? "border-evidence-predicted/40 bg-evidence-predicted/10 text-evidence-predicted" : "bg-muted/40 text-muted-foreground"}`}>
                        {compound.isControl ? compound.controlType ?? "control" : "exploratory"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
            Curcumin is a known assay-interference (PAINS) compound. A docking score does not
            address that liability, and no compound here is called a drug candidate or inhibitor.
          </p>
        </section>

        {/* Docking */}
        <section id="docking" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="06 · Docking" title="A pose is a hypothesis, with its settings">
            AutoDock Vina {job?.engineVersion ?? "1.2.7"} in an isolated worker. The box, seed,
            receptor preparation and control result are stored with the job.
          </SectionTitle>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.35fr_0.85fr]">
            <div className="rounded-md border bg-card p-3">
              {posable ? (
                <MolViewer
                  pdbUrl="/demo/5kir.pdb"
                  poseUrl={posable}
                  box={job?.boxJson ?? null}
                  height={460}
                  ariaLabel="Curcumin docking pose in COX-2"
                />
              ) : (
                <p className="p-10 text-center text-[11px] text-muted-foreground">Pose unavailable.</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><EvidenceBadge kind="predicted" /> pose · mode 1</span>
                <span>green sticks: curcumin</span>
                <span>teal box: search space</span>
              </div>
            </div>
            <div className="space-y-4">
              <div className="overflow-hidden rounded-md border">
                <div className="border-b px-3 py-2">
                  <p className="text-[12px] font-medium">Comparison within this run</p>
                </div>
                <table className="w-full text-[11px]">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="px-3 py-1.5 font-mono text-[8px] uppercase tracking-wider text-muted-foreground">Compound</th>
                      <th className="px-3 py-1.5 text-right font-mono text-[8px] uppercase tracking-wider text-muted-foreground">Best</th>
                      <th className="px-3 py-1.5 text-right font-mono text-[8px] uppercase tracking-wider text-muted-foreground">RMSD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {docked.map((row) => (
                      <tr key={row.compound}>
                        <td className="px-3 py-2">{row.compound}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(row.best, 2)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                          {row.rmsd !== null ? `${formatNumber(row.rmsd, 2)} Å` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="border-t px-3 py-2 text-[9px] leading-4 text-muted-foreground">
                  Values are Vina scores (kcal/mol), not binding affinities. The control is only a
                  redocking check for this preparation.
                </p>
              </div>
              <div className="rounded-md border bg-muted/30 p-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Redocking control</p>
                <p className="mt-1 font-mono text-xl tabular-nums">
                  {control?.rmsd ? `${formatNumber(control.rmsd, 2)} Å` : "—"}
                </p>
                <p className="mt-1 text-[10px] leading-5 text-muted-foreground">
                  Rofecoxib was redocked into the box derived from its own co-crystal pose; the
                  symmetry-corrected RMSD is below the common 2 Å benchmark. It is a workflow
                  control, not a universal guarantee.
                </p>
              </div>
              {curcuminRow?.result.interactionsJson && curcuminRow.result.interactionsJson.length > 0 && (
                <div className="rounded-md border bg-card">
                  <div className="border-b px-3 py-2">
                    <p className="text-[12px] font-medium">Curcumin contacts · mode 1</p>
                    <p className="font-mono text-[8px] text-muted-foreground">distance-based, 4.5 Å cutoff</p>
                  </div>
                  <ul className="max-h-44 divide-y overflow-auto">
                    {curcuminRow.result.interactionsJson.slice(0, 8).map((contact) => (
                      <li key={`${contact.residue}-${contact.type}-${contact.ligandAtom}`} className="flex items-center justify-between px-3 py-1.5 font-mono text-[9px]">
                        <span>{contact.residue}</span>
                        <span className="text-muted-foreground">{contact.type.replace(/_/g, " ")}</span>
                        <span className="tabular-nums text-muted-foreground">{contact.distanceAngstrom} Å</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Manifest */}
        <section id="manifest" className="cv-auto scroll-mt-28">
          <SectionTitle eyebrow="07 · Manifest" title="Reproducibility, not a claim">
            Every run stores its input hash, provider version, parameters and output summary. The
            manifest is the machine-readable record; the report is the human one.
          </SectionTitle>
          <div className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-md border bg-card p-4">
              <div className="flex items-center gap-2">
                <FileJson className="size-4 text-primary" aria-hidden />
                <p className="text-[12px] font-medium">Manifest</p>
              </div>
              <p className="mt-2 font-mono text-[10px] leading-5 text-muted-foreground">
                schema {report?.manifestJson?.schemaVersion ?? "biotarget.manifest/1.0"}
                <br />
                runs {report?.manifestJson?.runs.length ?? 0} · assets {report?.manifestJson?.assets.length ?? 0}
                <br />
                checksum {checksum ? `${checksum.slice(0, 24)}…` : "—"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <a href="/demo/manifest.json" download>
                    <Download className="mr-1.5 size-3.5" aria-hidden /> Download JSON
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <a href="/demo/panel.txt" download>Input panel</a>
                </Button>
              </div>
            </div>
            <div className="rounded-md border bg-card p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Provider releases</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px]">
                {Object.entries(report?.manifestJson?.providerVersions ?? {}).map(([provider, version]) => (
                  <div key={provider} className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">{provider}</dt>
                    <dd className="font-mono">{version}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[10px] leading-5 text-muted-foreground">
                The seeded project is read-only. Sign in to run the same workflow on your own data;
                the demo cannot be edited, and its fixtures are public.
              </p>
            </div>
          </div>
          <ResearchDisclaimer className="mt-4">
            This case study is exploratory. It does not establish that COX-2 is the correct target,
            that any compound binds, or that any compound inhibits the enzyme. Those claims require
            independent experimental validation.
          </ResearchDisclaimer>
        </section>
      </div>
    </div>
  );
}

function SectionTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-3xl">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-[26px] font-semibold tracking-tight sm:text-[32px]">{title}</h2>
      <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{children}</p>
    </div>
  );
}
