import Link from "next/link";
import { ArrowRight, AlertTriangle, ExternalLink, GitBranch, Info } from "lucide-react";
import { RunEvidenceButton } from "@/components/projects/run-evidence-button";
import { EvidenceBadge, ResearchDisclaimer, SourceRef, StatusChip } from "@/components/research/evidence";
import { NetworkGraph } from "@/components/research/network-graph";
import { EmptyState, SectionHeading } from "@/components/research/page";
import { Button } from "@/components/ui/button";
import { requireProject } from "@/lib/authz";
import { formatDate, formatNumber, formatPValue, formatPercent, formatScore } from "@/lib/format";
import { getLiterature, getMappingCounts, getNetwork, getPathways, getRanking } from "@/lib/queries";

export const metadata = { title: "Evidence" };

const componentLabels: Array<[string, string, string]> = [
  ["pathway", "Pathway", "bg-chart-1"],
  ["network", "Network", "bg-chart-3"],
  ["literature", "Literature", "bg-chart-2"],
  ["expression", "Expression", "bg-chart-5"],
];

export default async function EvidencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id);
  const [counts, network, pathways, ranking, literature] = await Promise.all([
    getMappingCounts(project.id),
    getNetwork(project.id),
    getPathways(project.id),
    getRanking(project.id),
    getLiterature(project.id),
  ]);

  const accepted = counts.accepted ?? 0;
  const hasResults = Boolean(network || pathways || ranking);
  const statuses = [network?.run.status, pathways?.run.status, literature?.run.status].filter(
    (status): status is "succeeded" | "partial" | "failed" => Boolean(status)
  );
  const pipelineStatusBase: "succeeded" | "partial" | "failed" | "queued" =
    statuses.length === 0
      ? "queued"
      : statuses.every((status) => status === "succeeded")
        ? "succeeded"
        : statuses.some((status) => status === "succeeded")
          ? "partial"
          : "failed";
  const literatureUnavailable = Boolean(pathways) && !literature;
  const pipelineStatus =
    literatureUnavailable && pipelineStatusBase === "succeeded" ? "partial" : pipelineStatusBase;

  if (accepted === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title="Map identifiers first"
        description="The evidence pipeline needs accepted gene symbols. Import a dataset and review ambiguous mappings before running STRING and Reactome."
        action={
          <Button asChild size="sm">
            <Link href={`/projects/${project.id}/data`}>Open data &amp; mapping</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border bg-card px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[14px] font-semibold">Evidence pipeline</h2>
            <EvidenceBadge kind="computed" />
            <StatusChip status={pipelineStatus} />
          </div>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-muted-foreground">
            STRING associations, Reactome over-representation, Europe PMC counts and the
            transparent ranking. Each step creates an immutable run with its provider version.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {network?.run?.provenanceJson?.[0] && (
              <SourceRef
                label={`STRING ${network.run.provenanceJson[0].version ?? ""}`}
                provider="STRING"
                version={network.run.provenanceJson[0].version}
                retrievedAt={formatDate(network.run.provenanceJson[0].retrievedAt)}
                sourceUrl="https://string-db.org/"
                detail="Associations are not direct physical binding."
              />
            )}
            {pathways?.run && (
              <SourceRef
                label="Reactome"
                provider="Reactome Analysis Service"
                retrievedAt={formatDate(pathways.run.startedAt ?? pathways.run.createdAt)}
                sourceUrl="https://reactome.org/AnalysisService/"
                detail={`${pathways.pathways.length} pathways stored; hit genes retrieved per pathway.`}
              />
            )}
            {literature?.run && (
              <SourceRef
                label="Europe PMC"
                provider="Europe PMC"
                retrievedAt={formatDate(literature.run.startedAt ?? literature.run.createdAt)}
                sourceUrl="https://europepmc.org/"
                detail="Publication counts are a proxy for research attention, not causal evidence."
              />
            )}
          </div>
          {literatureUnavailable && (
            <p className="mt-2 text-[10px] leading-5 text-warning">
              Europe PMC evidence is unavailable, so the literature component is omitted from the
              ranking. Coverage drops accordingly; no value is imputed.
            </p>
          )}
        </div>
        <RunEvidenceButton projectId={project.id} hasResults={hasResults} />
      </div>

      {!hasResults ? (
        <EmptyState
          icon={GitBranch}
          title="No evidence runs yet"
          description="Run the pipeline to retrieve association edges, pathway enrichment, literature counts and the first target ranking."
        />
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-[1.55fr_0.85fr]">
            <section className="rounded-md border bg-card p-4">
              <SectionHeading
                title="Protein association network"
                description={
                  network
                    ? `${network.nodes.length} nodes · ${network.edges.length} edges · required score ${String((network.run.configJson as { requiredScore?: number } | null)?.requiredScore ?? 400)}/1000`
                    : "STRING has not been run"
                }
                actions={<EvidenceBadge kind="observed" />}
              />
              <div className="mt-3">
                {network ? (
                  <NetworkGraph
                    nodes={network.nodes.map((node) => ({ id: node.nodeId, name: node.preferredName, isInput: node.isInput }))}
                    edges={network.edges.map((edge) => ({ source: edge.sourceNode, target: edge.targetNode, score: edge.score }))}
                  />
                ) : (
                  <p className="rounded-md border border-dashed p-8 text-center text-[11px] text-muted-foreground">
                    Run the pipeline to retrieve the STRING network.
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-md border bg-card">
              <div className="border-b px-4 py-3">
                <SectionHeading title="Top pathways" description="Reactome over-representation, adjusted p-value" />
              </div>
              {pathways ? (
                <ol className="divide-y">
                  {pathways.pathways.slice(0, 7).map((pathway) => (
                    <li key={pathway.id} className="px-4 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={pathway.sourceUrl ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="line-clamp-2 text-[11px] leading-5 hover:text-primary"
                        >
                          {pathway.name}
                        </a>
                        <span className="shrink-0 font-mono text-[9px] tabular-nums text-muted-foreground">
                          {formatPValue(pathway.adjustedPValue)}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                        {pathway.pathwayId} · {pathway.hitCount} hits
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="px-4 py-6 text-[11px] text-muted-foreground">No Reactome run.</p>
              )}
              {pathways && (
                <div className="border-t px-4 py-2">
                  <a href="https://reactome.org" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-primary">
                    Reactome <ExternalLink className="size-2.5" aria-hidden />
                  </a>
                </div>
              )}
            </section>
          </div>

          <section id="ranking" className="overflow-hidden rounded-md border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <SectionHeading
                title="Target ranking"
                description="Weighted evidence composite. Missing components reduce coverage; the score is never a probability."
              />
              {ranking && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                    {ranking.targets.length} targets · coverage{" "}
                    {formatPercent(ranking.targets[0]?.evidenceCoverage ?? 0)}
                  </span>
                  <EvidenceBadge kind="computed" />
                </div>
              )}
            </div>

            {!ranking ? (
              <p className="px-4 py-8 text-[11px] text-muted-foreground">
                Ranking has not been computed. Run the pipeline.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="bg-muted/50 text-left">
                      <tr>
                        <th className="w-10 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">#</th>
                        <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Gene</th>
                        <th className="px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Score</th>
                        <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">Components</th>
                        <th className="hidden px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Coverage</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y bg-card">
                      {ranking.targets.slice(0, 15).map((target) => {
                        const scores = target.componentScoresJson ?? {};
                        const warnings = target.warningsJson ?? [];
                        return (
                          <tr key={target.id} className="group hover:bg-muted/20">
                            <td className="px-3 py-2.5 font-mono text-[10px] text-muted-foreground">{target.rank}</td>
                            <td className="px-3 py-2.5">
                              <Link href={`/projects/${project.id}/targets/${target.geneSymbol}`} className="font-mono text-[12px] font-medium hover:text-primary">
                                {target.geneSymbol}
                              </Link>
                              {warnings.length > 0 && (
                                <span className="ml-2 inline-flex items-center gap-1 text-[9px] text-warning" title={warnings.map((warning) => warning.message).join(" ")}>
                                  <AlertTriangle className="size-2.5" aria-hidden /> {warnings.length}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[12px] font-semibold tabular-nums">
                              {formatScore(target.totalScore)}
                            </td>
                            <td className="hidden px-3 py-2.5 md:table-cell">
                              <div className="flex max-w-52 items-center gap-2">
                                <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                                  {componentLabels.map(([key, , color]) => {
                                    const value = scores[key as keyof typeof scores];
                                    if (value === undefined) return null;
                                    return <span key={key} className={color} style={{ width: `${value}%` }} title={`${key}: ${value}`} />;
                                  })}
                                </div>
                                <span className="font-mono text-[9px] text-muted-foreground">
                                  {Object.keys(scores).length}/4
                                </span>
                              </div>
                            </td>
                            <td className="hidden px-3 py-2.5 text-right font-mono text-[10px] tabular-nums text-muted-foreground sm:table-cell">
                              {formatPercent(target.evidenceCoverage)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <Link href={`/projects/${project.id}/targets/${target.geneSymbol}`} aria-label={`Inspect ${target.geneSymbol}`}>
                                <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2.5 text-[9px] text-muted-foreground">
                  {componentLabels.map(([key, label, color]) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                      <span className={`size-1.5 rounded-full ${color}`} aria-hidden /> {label}
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1">
                    <Info className="size-2.5" aria-hidden /> coverage = sum of available weights
                  </span>
                </div>
              </>
            )}
          </section>

          <div className="grid gap-6 xl:grid-cols-[1.55fr_0.85fr]">
            <section className="overflow-hidden rounded-md border">
              <div className="border-b px-4 py-3">
                <SectionHeading title="Pathway detail" description="Stored output, including hit genes and source records" />
              </div>
              <div className="scrollbar-thin max-h-[420px] overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-muted/80 text-left backdrop-blur">
                    <tr>
                      <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Pathway</th>
                      <th className="px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">p</th>
                      <th className="px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">FDR</th>
                      <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">Genes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-card">
                    {pathways?.pathways.slice(0, 20).map((pathway) => (
                      <tr key={pathway.id} className="align-top hover:bg-muted/20">
                        <td className="max-w-xs px-3 py-2.5">
                          <a href={pathway.sourceUrl ?? "#"} target="_blank" rel="noreferrer" className="hover:text-primary">
                            {pathway.name}
                          </a>
                          <span className="mt-0.5 block font-mono text-[9px] text-muted-foreground">{pathway.pathwayId}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[10px] tabular-nums">{formatPValue(pathway.pValue)}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-[10px] tabular-nums">{formatPValue(pathway.adjustedPValue)}</td>
                        <td className="hidden max-w-xs px-3 py-2.5 md:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {(pathway.hitGenesJson ?? []).slice(0, 6).map((gene) => (
                              <span key={gene} className="rounded-sm border bg-muted/40 px-1 py-0.5 font-mono text-[9px]">{gene}</span>
                            ))}
                            {(pathway.hitGenesJson?.length ?? 0) > 6 && (
                              <span className="font-mono text-[9px] text-muted-foreground">+{(pathway.hitGenesJson?.length ?? 0) - 6}</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-md border bg-card">
              <div className="border-b px-4 py-3">
                <SectionHeading title="Literature support" description="Europe PMC record counts, not causality" />
              </div>
              <ol className="divide-y">
                {literature?.counts.slice(0, 8).map((row) => {
                  const max = literature.counts[0]?.hitCount || 1;
                  return (
                    <li key={row.id} className="px-4 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px]">{row.gene}</span>
                        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{formatNumber(row.hitCount, 0)}</span>
                      </div>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-border">
                        <div className="h-full bg-chart-2" style={{ width: `${Math.max(4, (row.hitCount / max) * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="border-t px-4 py-2.5">
                <ResearchDisclaimer>
                  Publication counts reflect research attention and reporting bias. They are one
                  weighted component, never a measure of causal target validity.
                </ResearchDisclaimer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
