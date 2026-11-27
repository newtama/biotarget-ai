import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowRight, Boxes, GitBranch, Move3d } from "lucide-react";
import { EvidenceBadge, ResearchDisclaimer } from "@/components/research/evidence";
import { Button } from "@/components/ui/button";
import { requireProject } from "@/lib/authz";
import { DEFAULT_SCORING } from "@/lib/domain/types";
import { formatNumber, formatPValue, formatPercent, formatScore } from "@/lib/format";
import { getLiterature, getNetwork, getPathways, getRanking } from "@/lib/queries";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  return { title: `${decodeURIComponent(symbol).toUpperCase()} · target` };
}

export default async function TargetPage({
  params,
}: {
  params: Promise<{ id: string; symbol: string }>;
}) {
  const { id, symbol } = await params;
  const { project } = await requireProject(id);
  const [ranking, pathways, network, literature] = await Promise.all([
    getRanking(project.id),
    getPathways(project.id),
    getNetwork(project.id),
    getLiterature(project.id),
  ]);
  if (!ranking) notFound();

  const gene = decodeURIComponent(symbol).toUpperCase();
  const target = ranking.targets.find((row) => row.geneSymbol.toUpperCase() === gene);
  if (!target) notFound();

  const scores = target.componentScoresJson ?? {};
  const warnings = target.warningsJson ?? [];
  const sensitivity = target.sensitivityJson ?? {};
  const memberships = (pathways?.pathways ?? []).filter((row) => (row.hitGenesJson ?? []).includes(target.geneSymbol));
  const neighbors = (network?.edges ?? [])
    .filter((edge) => edge.sourceNode === target.geneSymbol || edge.targetNode === target.geneSymbol)
    .map((edge) => ({
      gene: edge.sourceNode === target.geneSymbol ? edge.targetNode : edge.sourceNode,
      score: edge.score,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  const literatureRow = literature?.counts.find((row) => row.gene === target.geneSymbol);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border bg-card p-5">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-mono text-[28px] font-semibold leading-none">{target.geneSymbol}</p>
            <EvidenceBadge kind="computed" />
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">
            Rank {target.rank} of {ranking.targets.length} · evidence coverage{" "}
            {formatPercent(target.evidenceCoverage)} · {Object.keys(scores).length} of 4 components
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href={`/projects/${project.id}/structures?q=${encodeURIComponent(target.geneSymbol)}`}>
                <GitBranch className="mr-1.5 size-3.5" aria-hidden /> Find structures
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/projects/${project.id}/compounds`}>
                <Boxes className="mr-1.5 size-3.5" aria-hidden /> Compounds
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/projects/${project.id}/docking`}>
                <Move3d className="mr-1.5 size-3.5" aria-hidden /> Docking studio
              </Link>
            </Button>
          </div>
        </div>
        <div className="text-right">
          <p className="font-mono text-4xl font-semibold tabular-nums">{formatScore(target.totalScore)}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            composite score / 100
          </p>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-md border border-warning/30 bg-warning/5 p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-warning" aria-hidden />
            <p className="text-[12px] font-medium">Caveats attached to this score</p>
          </div>
          <ul className="mt-2 space-y-1.5">
            {warnings.map((warning) => (
              <li key={warning.code} className="text-[11px] leading-5 text-muted-foreground">
                <span className="mr-1.5 rounded-sm border border-warning/30 bg-warning/10 px-1 py-0.5 font-mono text-[8px] uppercase text-warning">
                  {warning.severity}
                </span>
                {warning.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_0.9fr]">
        <section className="overflow-hidden rounded-md border">
          <div className="border-b px-4 py-3">
            <h2 className="text-[13px] font-semibold">Score decomposition</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Weights renormalise over the components that exist. Missing evidence is shown,
              not imputed.
            </p>
          </div>
          <table className="w-full text-[12px]">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Component</th>
                <th className="px-4 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Weight</th>
                <th className="px-4 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Score</th>
                <th className="hidden px-4 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Contribution</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(["expression", "pathway", "network", "literature"] as const).map((key) => {
                const value = scores[key];
                const weight = DEFAULT_SCORING.weights[key];
                return (
                  <tr key={key} className={value === undefined ? "text-muted-foreground" : ""}>
                    <td className="px-4 py-2.5 capitalize">{key}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[10px] tabular-nums">{formatPercent(weight)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[11px] tabular-nums">
                      {value === undefined ? "unavailable" : formatScore(value)}
                    </td>
                    <td className="hidden px-4 py-2.5 text-right font-mono text-[10px] tabular-nums text-muted-foreground sm:table-cell">
                      {value === undefined ? "—" : formatNumber((value * weight) / 100, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t bg-muted/30">
              <tr>
                <td className="px-4 py-2.5 text-[11px] font-medium">Composite</td>
                <td className="px-4 py-2.5 text-right font-mono text-[10px]">{formatPercent(target.evidenceCoverage)}</td>
                <td className="px-4 py-2.5 text-right font-mono text-[12px] font-semibold tabular-nums">{formatScore(target.totalScore)}</td>
                <td className="hidden px-4 py-2.5 text-right font-mono text-[10px] text-muted-foreground sm:table-cell">coverage renormalised</td>
              </tr>
            </tfoot>
          </table>
          <div className="border-t px-4 py-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">Sensitivity</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {Object.entries(sensitivity).map(([name, value]) => (
                <div key={name} className="rounded-sm border bg-muted/30 px-2 py-1.5">
                  <p className="truncate font-mono text-[8px] uppercase tracking-wider text-muted-foreground">{name.replace(/_/g, " ")}</p>
                  <p className="mt-0.5 font-mono text-[12px] tabular-nums">{formatScore(value)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-md border bg-card">
            <div className="border-b px-4 py-3">
              <h2 className="text-[13px] font-semibold">Pathway evidence</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{memberships.length} enriched pathways contain this gene</p>
            </div>
            {memberships.length === 0 ? (
              <p className="px-4 py-5 text-[11px] text-muted-foreground">No enriched pathway contains this gene.</p>
            ) : (
              <ul className="divide-y">
                {memberships.slice(0, 6).map((pathway) => (
                  <li key={pathway.id} className="px-4 py-2">
                    <a href={pathway.sourceUrl ?? "#"} target="_blank" rel="noreferrer" className="line-clamp-2 text-[11px] leading-5 hover:text-primary">
                      {pathway.name}
                    </a>
                    <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                      FDR {formatPValue(pathway.adjustedPValue)} · {pathway.hitCount} hits
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-md border bg-card">
            <div className="border-b px-4 py-3">
              <h2 className="text-[13px] font-semibold">Network neighbours</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">STRING association score, not binding affinity</p>
            </div>
            <ul className="divide-y">
              {neighbors.map((neighbor) => (
                <li key={neighbor.gene} className="flex items-center justify-between px-4 py-2 font-mono text-[10px]">
                  <span>{neighbor.gene}</span>
                  <span className="text-muted-foreground">{neighbor.score.toFixed(3)}</span>
                </li>
              ))}
              {neighbors.length === 0 && <li className="px-4 py-5 text-[11px] text-muted-foreground">No network edges.</li>}
            </ul>
          </div>

          <div className="rounded-md border bg-card p-4">
            <h2 className="text-[13px] font-semibold">Literature count</h2>
            <p className="mt-1 font-mono text-2xl tabular-nums">{formatNumber(literatureRow?.hitCount ?? 0, 0)}</p>
            <p className="mt-1 text-[10px] leading-5 text-muted-foreground">
              records matching the docking / inhibitor / structure query on Europe PMC.
            </p>
          </div>
        </aside>
      </div>

      <ResearchDisclaimer>
        The composite is a versioned evidence rubric, not a trained predictor and not a
        probability. Selecting this target for structural work is a human decision; record the
        rationale in the report.
      </ResearchDisclaimer>

      <Link href={`/projects/${project.id}/evidence#ranking`} className="inline-flex items-center gap-1 text-[11px] text-primary">
        <ArrowRight className="size-3 rotate-180" aria-hidden /> Back to ranking
      </Link>
    </div>
  );
}
