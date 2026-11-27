import { desc, eq, inArray, sql as drizzleSql } from "drizzle-orm";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  KeyRound,
  ServerCog,
  Timer,
} from "lucide-react";
import { PageHeader, Metric, SectionHeading } from "@/components/research/page";
import { db, sql as client } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { analysisRuns, auditEvents, jobs, projects } from "@/lib/schema";
import { requireAuth } from "@/lib/session";

export const metadata = { title: "System" };

export default async function SystemPage() {
  const session = await requireAuth();

  const [ping, ownedProjects] = await Promise.all([
    (async () => {
      try {
        await client`select 1 as ping`;
        return true;
      } catch {
        return false;
      }
    })(),
    db.select({ id: projects.id }).from(projects).where(eq(projects.ownerId, session.user.id)),
  ]);
  const projectIds = ownedProjects.map((project) => project.id);

  const [runCounts, jobCounts, recentJobs, recentAudit, versions] = await Promise.all([
    db
      .select({ status: analysisRuns.status, count: drizzleSql<number>`count(*)::int` })
      .from(analysisRuns)
      .where(projectIds.length ? inArray(analysisRuns.projectId, projectIds) : drizzleSql`false`)
      .groupBy(analysisRuns.status),
    db
      .select({ status: jobs.status, count: drizzleSql<number>`count(*)::int` })
      .from(jobs)
      .groupBy(jobs.status),
    db
      .select()
      .from(jobs)
      .where(projectIds.length ? inArray(jobs.projectId, projectIds) : drizzleSql`false`)
      .orderBy(desc(jobs.createdAt))
      .limit(8),
    db
      .select()
      .from(auditEvents)
      .where(projectIds.length ? inArray(auditEvents.projectId, projectIds) : drizzleSql`false`)
      .orderBy(desc(auditEvents.createdAt))
      .limit(12),
    db
      .select({ toolVersions: analysisRuns.toolVersionsJson })
      .from(analysisRuns)
      .where(projectIds.length ? inArray(analysisRuns.projectId, projectIds) : drizzleSql`false`)
      .limit(40),
  ]);

  const runsByStatus = Object.fromEntries(runCounts.map((row) => [row.status, row.count]));
  const jobsByStatus = Object.fromEntries(jobCounts.map((row) => [row.status, row.count]));
  const providerVersions: Record<string, string> = {
    "AutoDock Vina": "1.2.7",
    "STRING": "12.5",
    Reactome: "Analysis Service",
    "RCSB PDB": "Data API",
    PubChem: "PUG REST",
    "Europe PMC": "REST",
    Meeko: "0.8.0",
    "RDKit": "2026.9.2",
  };
  const providerLabels: Record<string, string> = {
    string: "STRING",
    reactome: "Reactome",
    mygene: "MyGene.info",
    europepmc: "Europe PMC",
    vina: "AutoDock Vina",
    meeko: "Meeko",
    rdkit: "RDKit",
    node: "Node.js",
    rubric: "Scoring rubric",
  };
  for (const row of versions) {
    for (const [provider, version] of Object.entries(row.toolVersions ?? {})) {
      if (typeof version === "string" && version.length < 60) {
        providerVersions[providerLabels[provider] ?? provider] = version;
      }
    }
  }

  const env = [
    { label: "PostgreSQL", value: Boolean(process.env.POSTGRES_URL), hint: "Required" },
    { label: "OpenRouter", value: Boolean(process.env.OPENROUTER_API_KEY), hint: "AI explainer" },
    { label: "Blob storage", value: Boolean(process.env.BLOB_READ_WRITE_TOKEN), hint: "Optional; local artefacts otherwise" },
  ];

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        eyebrow="Operations"
        title="System"
        description="What is configured, what the worker is doing, and what happened. Built for the question “why didn't that run finish?”."
      />

      <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border sm:grid-cols-4">
        {[
          { label: "Database", value: ping ? "Online" : "Offline", hint: "PostgreSQL" },
          { label: "Queue", value: `${jobsByStatus.queued ?? 0} queued`, hint: `${jobsByStatus.running ?? 0} running` },
          { label: "Runs", value: runsByStatus.succeeded ?? 0, hint: `${runsByStatus.failed ?? 0} failed` },
          { label: "Projects", value: ownedProjects.length, hint: "owned by you" },
        ].map((metric) => (
          <div key={metric.label} className="bg-card p-4">
            <Metric
              label={metric.label}
              value={
                metric.label === "Database" ? (
                  <span className="flex items-center gap-1.5 text-[15px]">
                    <span className={`size-1.5 rounded-full ${ping ? "bg-success" : "bg-destructive"}`} aria-hidden />
                    {metric.value}
                  </span>
                ) : (
                  metric.value
                )
              }
              hint={metric.hint}
            />
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="overflow-hidden rounded-md border">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <SectionHeading title="Job queue" description="Durable Postgres queue with SKIP LOCKED" />
            <Timer className="size-4 text-muted-foreground" aria-hidden />
          </div>
          {recentJobs.length === 0 ? (
            <p className="px-4 py-6 text-[11px] text-muted-foreground">
              No jobs yet. Docking jobs appear here after a run is queued.
            </p>
          ) : (
            <table className="w-full text-[11px]">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Job</th>
                  <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Type</th>
                  <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Status</th>
                  <th className="hidden px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Attempts</th>
                  <th className="hidden px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {recentJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="px-3 py-2 font-mono text-[9px]">{job.id.slice(0, 8)}</td>
                    <td className="px-3 py-2 capitalize">{job.type.replace(/_/g, " ")}</td>
                    <td className="px-3 py-2">
                      <span className={`font-mono text-[9px] uppercase tracking-wider ${
                        job.status === "succeeded" ? "text-success" : job.status === "failed" ? "text-destructive" : job.status === "running" ? "text-primary" : "text-muted-foreground"
                      }`}>
                        {job.status}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2 font-mono text-[9px] sm:table-cell">{job.attempts}/{job.maxAttempts}</td>
                    <td className="hidden px-3 py-2 font-mono text-[9px] text-muted-foreground md:table-cell">{formatDateTime(job.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-md border bg-card p-4">
          <SectionHeading title="Configuration" description="Server-side flags only; no secrets shown" />
          <ul className="mt-3 space-y-2">
            {env.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 rounded-sm border px-3 py-2">
                <span className="flex items-center gap-2 text-[11px]">
                  {item.label === "PostgreSQL" ? <Database className="size-3.5 text-muted-foreground" aria-hidden /> : item.label === "OpenRouter" ? <KeyRound className="size-3.5 text-muted-foreground" aria-hidden /> : <HardDrive className="size-3.5 text-muted-foreground" aria-hidden />}
                  <span>
                    {item.label}
                    <span className="block text-[9px] text-muted-foreground">{item.hint}</span>
                  </span>
                </span>
                <span className={`inline-flex items-center gap-1 font-mono text-[9px] uppercase ${item.value ? "text-success" : "text-warning"}`}>
                  {item.value ? <CheckCircle2 className="size-3" aria-hidden /> : <AlertTriangle className="size-3" aria-hidden />}
                  {item.value ? "configured" : "not set"}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-sm border bg-muted/30 p-3 text-[10px] leading-5 text-muted-foreground">
            <p className="flex items-center gap-1.5 font-medium text-foreground">
              <ServerCog className="size-3.5" aria-hidden /> Worker
            </p>
            <p className="mt-1">
              Run <code className="rounded bg-background px-1 font-mono">pnpm worker</code> alongside
              the web app (or <code className="rounded bg-background px-1 font-mono">pnpm dev:all</code>).
              A queued docking job will not move without it.
            </p>
          </div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <section className="rounded-md border bg-card p-4">
          <SectionHeading title="Recorded provider versions" description="Latest values stored by your runs" />
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[10px]">
            {Object.entries(providerVersions).sort(([a], [b]) => a.localeCompare(b)).map(([provider, version]) => (
              <div key={provider} className="flex justify-between gap-2 border-b pb-1">
                <dt className="text-muted-foreground">{provider}</dt>
                <dd className="truncate font-mono" title={version}>{version}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="overflow-hidden rounded-md border">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <SectionHeading title="Audit trail" description="Sensitive actions on your projects" />
            <Activity className="size-4 text-muted-foreground" aria-hidden />
          </div>
          {recentAudit.length === 0 ? (
            <p className="px-4 py-6 text-[11px] text-muted-foreground">No audit events yet.</p>
          ) : (
            <ul className="divide-y">
              {recentAudit.map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-3 px-4 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[10px]">{event.action}</p>
                    <p className="mt-0.5 truncate font-mono text-[8px] text-muted-foreground">
                      {event.objectType ?? "object"} {event.objectId?.slice(0, 8) ?? ""}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[8px] text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
