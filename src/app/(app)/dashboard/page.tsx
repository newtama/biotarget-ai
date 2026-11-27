import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import {
  ArrowRight,
  ArrowUpRight,
  Beaker,
  Boxes,
  FileText,
  FolderKanban,
  GitBranch,
  Plus,
  ScrollText,
} from "lucide-react";
import { StatusChip } from "@/components/research/evidence";
import { PageHeader, Metric, EmptyState } from "@/components/research/page";
import { Button } from "@/components/ui/button";
import { getDemoProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { RUN_LABELS } from "@/lib/domain/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { analysisRuns, compounds, projects, reports } from "@/lib/schema";
import { requireAuth } from "@/lib/session";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const session = await requireAuth();
  const [ownedProjects, demo] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, session.user.id))
      .orderBy(desc(projects.updatedAt)),
    getDemoProject(),
  ]);

  const projectIds = ownedProjects.map((project) => project.id);
  const [runs, compoundRows, reportRows] = projectIds.length
    ? await Promise.all([
        db
          .select()
          .from(analysisRuns)
          .where(inArray(analysisRuns.projectId, projectIds))
          .orderBy(desc(analysisRuns.createdAt))
          .limit(60),
        db.select().from(compounds).where(inArray(compounds.projectId, projectIds)),
        db.select().from(reports).where(inArray(reports.projectId, projectIds)),
      ])
    : [[], [], []];

  const succeeded = runs.filter((run) => run.status === "succeeded").length;
  const latestByProject = new Map<string, (typeof runs)[number]>();
  for (const run of runs) {
    if (!latestByProject.has(run.projectId)) latestByProject.set(run.projectId, run);
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        eyebrow="Workspace"
        title={`Good to see you, ${session.user.name?.split(" ")[0] ?? "researcher"}`}
        description="Your projects, recent computational activity, and the state of the evidence pipeline."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/demo">
                Open case study <ArrowUpRight className="ml-1.5 size-3.5" aria-hidden />
              </Link>
            </Button>
            <Button asChild>
              <Link href="/projects/new">
                <Plus className="mr-1.5 size-4" aria-hidden /> New project
              </Link>
            </Button>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border sm:grid-cols-4">
        {[
          { label: "Projects", value: ownedProjects.length, hint: `${ownedProjects.filter((p) => p.status === "active").length} active` },
          { label: "Successful runs", value: succeeded, hint: `${runs.length} recorded` },
          { label: "Compounds", value: compoundRows.length, hint: "curated across projects" },
          { label: "Reports", value: reportRows.length, hint: "exported artefacts" },
        ].map((metric) => (
          <div key={metric.label} className="bg-card p-4">
            <Metric label={metric.label} value={metric.value} hint={metric.hint} />
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.6fr_0.9fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Your projects</h2>
            <Link href="/projects" className="text-[11px] text-muted-foreground hover:text-primary">
              View all
            </Link>
          </div>
          {ownedProjects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Create a project, import a gene list or DEG table, and build an evidence-traceable target shortlist."
              action={
                <Button asChild size="sm">
                  <Link href="/projects/new">Create your first project</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {ownedProjects.slice(0, 6).map((project) => {
                const latest = latestByProject.get(project.id);
                return (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className="group rounded-md border bg-card p-4 transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">{project.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {project.organismName} · {project.organismTaxid}
                        </p>
                      </div>
                      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </div>
                    <p className="mt-3 line-clamp-2 text-[11px] leading-5 text-muted-foreground">
                      {project.researchQuestion}
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t pt-2.5">
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                        {latest ? RUN_LABELS[latest.runType] : "No runs yet"}
                      </span>
                      {latest ? <StatusChip status={latest.status} /> : <span className="text-[10px] text-muted-foreground">Setup</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {demo && (
            <Link
              href="/demo"
              className="mt-3 flex items-center justify-between gap-4 rounded-md border border-primary/25 bg-primary/4 p-4 transition-colors hover:bg-primary/8"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex size-8 items-center justify-center rounded-md border border-primary/25 bg-background text-primary">
                  <Beaker className="size-4" aria-hidden />
                </div>
                <div>
                  <p className="text-[13px] font-medium">COX-2 case study · read-only</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                    24 genes, STRING network, Reactome pathways, 5KIR, six compounds and a
                    verified Vina redocking control.
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
            </Link>
          )}
        </section>

        <aside className="space-y-6">
          <section className="rounded-md border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-[13px] font-semibold">Recent activity</h2>
              <ScrollText className="size-3.5 text-muted-foreground" aria-hidden />
            </div>
            {runs.length === 0 ? (
              <p className="px-4 py-6 text-[12px] text-muted-foreground">
                No runs recorded yet. Import data to begin.
              </p>
            ) : (
              <ul className="divide-y">
                {runs.slice(0, 7).map((run) => (
                  <li key={run.id} className="flex items-start gap-3 px-4 py-2.5">
                    <span className="mt-1 text-muted-foreground" aria-hidden>
                      {run.runType === "network" ? <GitBranch className="size-3.5" /> : run.runType === "docking" ? <Boxes className="size-3.5" /> : run.runType === "report" ? <FileText className="size-3.5" /> : <ScrollText className="size-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px]">{RUN_LABELS[run.runType]}</p>
                      <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                        {formatDateTime(run.createdAt)}
                      </p>
                    </div>
                    <StatusChip status={run.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-md border bg-card p-4">
            <h2 className="text-[13px] font-semibold">Provider status</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Versions recorded with every run
            </p>
            <ul className="mt-3 space-y-2">
              {[
                ["STRING", "12.5"],
                ["Reactome", "current release"],
                ["RCSB PDB", "Data API"],
                ["PubChem", "PUG REST"],
                ["AutoDock Vina", "1.2.7"],
              ].map(([provider, version]) => (
                <li key={provider} className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-success" aria-hidden />
                    {provider}
                  </span>
                  <span className="font-mono text-[9px] text-muted-foreground">{version}</span>
                </li>
              ))}
            </ul>
            <Link href="/system" className="mt-4 inline-flex items-center gap-1 text-[11px] text-primary">
              System detail <ArrowRight className="size-3" aria-hidden />
            </Link>
          </section>

          <section className="rounded-md border bg-muted/30 p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
              Last sign-in
            </p>
            <p className="mt-1 font-mono text-[11px]">{formatDate(new Date())}</p>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              Research use only. Do not upload identifiable patient data.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
