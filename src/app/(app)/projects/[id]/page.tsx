import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import {
  ArrowRight,
  Boxes,
  Check,
  Circle,
  Database,
  FileText,
  FlaskConical,
  GitBranch,
  Move3d,
  Target,
} from "lucide-react";
import { ExplainPanel } from "@/components/projects/explain-panel";
import { StatusChip } from "@/components/research/evidence";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { RUN_LABELS } from "@/lib/domain/types";
import { formatDateTime, formatPercent } from "@/lib/format";
import { getNetwork, getPathways, getProjectOverview, getRanking } from "@/lib/queries";
import { analysisRuns } from "@/lib/schema";

export const metadata = { title: "Project overview" };

export default async function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { project } = await requireProject(id);
  const [overview, network, pathways, ranking, recentRuns] = await Promise.all([
    getProjectOverview(project.id),
    getNetwork(project.id),
    getPathways(project.id),
    getRanking(project.id),
    db
      .select()
      .from(analysisRuns)
      .where(eq(analysisRuns.projectId, project.id))
      .orderBy(desc(analysisRuns.createdAt))
      .limit(8),
  ]);

  const accepted = overview.mappingCounts.accepted ?? 0;
  const ambiguous = overview.mappingCounts.ambiguous ?? 0;
  const topTarget = ranking?.targets[0];
  const steps = [
    {
      title: "Data & mapping",
      icon: Database,
      href: `/projects/${project.id}/data`,
      done: accepted > 0,
      detail: accepted > 0 ? `${accepted} accepted${ambiguous ? `, ${ambiguous} to review` : ""}` : "No identifiers imported",
    },
    {
      title: "Network & pathways",
      icon: GitBranch,
      href: `/projects/${project.id}/evidence`,
      done: Boolean(network && pathways),
      detail: network && pathways ? `${network.edges.length} edges · ${pathways.pathways.length} pathways` : "Evidence not run",
    },
    {
      title: "Target ranking",
      icon: Target,
      href: `/projects/${project.id}/evidence#ranking`,
      done: Boolean(ranking),
      detail: topTarget ? `${topTarget.geneSymbol} leads · ${formatPercent(topTarget.evidenceCoverage)} coverage` : "Ranking not computed",
    },
    {
      title: "Structure",
      icon: FlaskConical,
      href: `/projects/${project.id}/structures`,
      done: overview.structureCount > 0,
      detail: overview.structureCount > 0 ? `${overview.structureCount} structure selected` : "No structure selected",
    },
    {
      title: "Compounds",
      icon: Boxes,
      href: `/projects/${project.id}/compounds`,
      done: overview.compoundCount > 0,
      detail: overview.compoundCount > 0 ? `${overview.compoundCount} compounds curated` : "No compounds",
    },
    {
      title: "Docking",
      icon: Move3d,
      href: `/projects/${project.id}/docking`,
      done: overview.dockingCount > 0,
      detail: overview.dockingCount > 0 ? `${overview.dockingCount} docking job${overview.dockingCount === 1 ? "" : "s"}` : "No docking run",
    },
    {
      title: "Report",
      icon: FileText,
      href: `/projects/${project.id}/reports`,
      done: overview.reportCount > 0,
      detail: overview.reportCount > 0 ? `${overview.reportCount} report${overview.reportCount === 1 ? "" : "s"}` : "No report exported",
    },
  ];

  const next = steps.find((step) => !step.done);

  return (
    <div className="space-y-7">
      <div className="grid gap-6 xl:grid-cols-[1.55fr_0.85fr]">
        <section className="rounded-md border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-[13px] font-semibold">Workflow</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              State is derived from stored runs, never hard-coded.
            </p>
          </div>
          <ol className="divide-y">
            {steps.map((step, index) => (
              <li key={step.title}>
                <Link
                  href={step.href}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-sm border ${
                      step.done
                        ? "border-success/30 bg-success/10 text-success"
                        : "bg-muted/40 text-muted-foreground"
                    }`}
                  >
                    {step.done ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-2.5" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <step.icon className="size-3.5 text-muted-foreground" aria-hidden />
                      <p className="text-[12px] font-medium">{step.title}</p>
                      <span className="font-mono text-[9px] text-muted-foreground">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{step.detail}</p>
                  </div>
                  <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <aside className="space-y-4">
          <div className="rounded-md border border-primary/25 bg-primary/4 p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-primary">
              Next action
            </p>
            {next ? (
              <>
                <p className="mt-1.5 text-[14px] font-medium">{next.title}</p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{next.detail}. Continue the workflow here.</p>
                <Link
                  href={next.href}
                  className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-primary"
                >
                  Continue <ArrowRight className="size-3" aria-hidden />
                </Link>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-[14px] font-medium">Workflow complete</p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  Every stage has a recorded run. Re-run any step to create a new immutable record.
                </p>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
            {[
              ["Edges", network?.edges.length ?? 0],
              ["Pathways", pathways?.pathways.length ?? 0],
              ["Compounds", overview.compoundCount],
              ["Reports", overview.reportCount],
            ].map(([label, value]) => (
              <div key={label} className="bg-card p-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
                <p className="mt-1 font-mono text-lg tabular-nums">{value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-md border bg-muted/30 p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
              Provenance
            </p>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              Every run stores its input hash, provider version, parameters and output
              summary. Cloning a run creates a new record; the original is never edited.
            </p>
          </div>
        </aside>
      </div>

      <ExplainPanel projectId={project.id} />

      <section className="overflow-hidden rounded-md border">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-[13px] font-semibold">Recent runs</h2>
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
            {recentRuns.length} most recent
          </span>
        </div>
        {recentRuns.length === 0 ? (
          <p className="px-4 py-8 text-[12px] text-muted-foreground">
            No runs yet. Import data to create the first mapping run.
          </p>
        ) : (
          <table className="w-full text-[12px]">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Run</th>
                <th className="hidden px-4 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground sm:table-cell">Finished</th>
                <th className="px-4 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Status</th>
                <th className="hidden px-4 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground lg:table-cell">Input hash</th>
              </tr>
            </thead>
            <tbody className="divide-y bg-card">
              {recentRuns.map((run) => (
                <tr key={run.id} className="hover:bg-muted/20">
                  <td className="px-4 py-2.5">{RUN_LABELS[run.runType]}</td>
                  <td className="hidden px-4 py-2.5 font-mono text-[10px] text-muted-foreground sm:table-cell">
                    {formatDateTime(run.finishedAt ?? run.createdAt)}
                  </td>
                  <td className="px-4 py-2.5"><StatusChip status={run.status} /></td>
                  <td className="hidden px-4 py-2.5 font-mono text-[10px] text-muted-foreground lg:table-cell">
                    {run.inputHash ? `${run.inputHash.slice(0, 12)}…` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
