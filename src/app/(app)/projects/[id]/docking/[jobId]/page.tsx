import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Info, TriangleAlert } from "lucide-react";
import { AutoRefresh } from "@/components/research/auto-refresh";
import { ResearchDisclaimer, StatusChip } from "@/components/research/evidence";
import { MolViewer } from "@/components/research/mol-viewer";
import { SectionHeading } from "@/components/research/page";
import { requireProject } from "@/lib/authz";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getJob } from "@/lib/jobs";
import { getDockingJob } from "@/lib/queries";

export default async function DockingJobPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jobId: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { id, jobId } = await params;
  const { c } = await searchParams;
  const { project } = await requireProject(id);
  const data = await getDockingJob(project.id, jobId);
  if (!data) notFound();
  const { job, results } = data;
  const queue = job.queueJobId ? await getJob(job.queueJobId) : null;

  const grouped = new Map<
    string,
    {
      compound: (typeof results)[number]["compound"];
      modes: Array<(typeof results)[number]["result"]>;
      best: number;
      pose: (typeof results)[number]["result"] | null;
      referenceRmsd: number | null;
    }
  >();
  for (const row of results) {
    const current = grouped.get(row.compound.id);
    if (!current) {
      grouped.set(row.compound.id, {
        compound: row.compound,
        modes: [row.result],
        best: row.result.affinity,
        pose: row.result.poseStorageKey ? row.result : null,
        referenceRmsd: row.result.referenceRmsd ?? null,
      });
    } else {
      current.modes.push(row.result);
      current.best = Math.min(current.best, row.result.affinity);
      if (!current.pose && row.result.poseStorageKey) current.pose = row.result;
      if (row.result.referenceRmsd !== null) current.referenceRmsd = row.result.referenceRmsd;
    }
  }
  const compounds = [...grouped.values()].sort((a, b) => a.best - b.best);
  const selected = compounds.find((entry) => entry.compound.id === c) ?? compounds[0];
  const active = job.status === "queued" || job.status === "running";

  return (
    <div className="space-y-6">
      <AutoRefresh active={active} />
      <Link href={`/projects/${project.id}/docking`} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3" aria-hidden /> Docking studio
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border bg-card p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-[15px] font-semibold">Job {job.id.slice(0, 8)}</h2>
            <StatusChip status={job.status} />
            <span className="rounded-sm border bg-muted/40 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
              {job.engine} {job.engineVersion}
            </span>
          </div>
          <p className="mt-1 font-mono text-[9px] text-muted-foreground">
            created {formatDateTime(job.createdAt)}
            {job.startedAt ? ` · started ${formatDateTime(job.startedAt)}` : ""}
            {job.finishedAt ? ` · finished ${formatDateTime(job.finishedAt)}` : ""}
          </p>
          <p className="mt-2 max-w-2xl text-[11px] leading-5 text-muted-foreground">
            {job.compoundCount} ligand{job.compoundCount === 1 ? "" : "s"} · seed {job.seed} ·{" "}
            {String((job.parametersJson as { exhaustiveness?: number } | null)?.exhaustiveness ?? "—")} exhaustiveness ·{" "}
            {String((job.parametersJson as { num_modes?: number } | null)?.num_modes ?? "—")} poses
          </p>
        </div>
        {job.status === "failed" && job.errorJson && (
          <div className="max-w-sm rounded-sm border border-destructive/30 bg-destructive/5 p-2.5 text-[10px] leading-5 text-destructive">
            <p className="font-medium">{job.errorJson.message}</p>
            {job.errorJson.detail && <p className="mt-1 font-mono text-[9px]">{job.errorJson.detail.slice(0, 300)}</p>}
          </div>
        )}
        {active && (
          <div className="flex items-center gap-2 rounded-sm border bg-muted/30 px-2.5 py-1.5 text-[10px] text-muted-foreground">
            <Clock className="size-3.5 animate-pulse" aria-hidden />
            {job.status === "queued" ? "Waiting for the worker — start it with pnpm worker" : "Docking in progress"}
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_0.9fr]">
        <div className="space-y-5">
          {selected ? (
            <>
              <section className="rounded-md border bg-card p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <SectionHeading
                    title={selected.compound.name}
                    description={`Best mode ${formatNumber(selected.best, 2)} kcal/mol · ${selected.modes.length} poses`}
                  />
                  {selected.pose && (
                    <span className="rounded-sm border border-evidence-predicted/30 bg-evidence-predicted/10 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-evidence-predicted">
                      predicted pose
                    </span>
                  )}
                </div>
                {selected.pose ? (
                  <MolViewer
                    pdbUrl={`/api/projects/${project.id}/structures/${job.structureId}/pdb`}
                    poseUrl={`/api/projects/${project.id}/docking/${job.id}/poses/${selected.pose.id}`}
                    box={job.boxJson ?? null}
                    height={460}
                    ariaLabel={`Docking pose for ${selected.compound.name}`}
                  />
                ) : (
                  <p className="rounded-md border border-dashed p-8 text-center text-[11px] text-muted-foreground">
                    No pose file stored for this compound.
                  </p>
                )}
              </section>

              <section className="overflow-hidden rounded-md border">
                <div className="border-b px-4 py-2.5">
                  <SectionHeading title="Pose scores" description="Vina scoring-function output, not a binding affinity" />
                </div>
                <table className="w-full text-[11px]">
                  <thead className="bg-muted/50 text-left">
                    <tr>
                      <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Mode</th>
                      <th className="px-3 py-2 text-right font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Affinity</th>
                      <th className="px-3 py-2 text-right font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">RMSD l.b.</th>
                      <th className="px-3 py-2 text-right font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">RMSD u.b.</th>
                      <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Pose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selected.modes
                      .sort((a, b) => a.poseIndex - b.poseIndex)
                      .map((mode) => (
                        <tr key={mode.id} className={mode.poseStorageKey ? "bg-evidence-predicted/5" : ""}>
                          <td className="px-3 py-2 font-mono">{mode.poseIndex}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(mode.affinity, 2)}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">{formatNumber(mode.rmsdLowerBound, 2)}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">{formatNumber(mode.rmsdUpperBound, 2)}</td>
                          <td className="px-3 py-2 font-mono text-[9px] text-muted-foreground">
                            {mode.poseStorageKey ? "stored" : "—"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </section>
            </>
          ) : (
            <p className="rounded-md border border-dashed p-8 text-center text-[11px] text-muted-foreground">
              Results will appear when the worker finishes.
            </p>
          )}
        </div>

        <aside className="space-y-4">
          <div className="rounded-md border bg-card">
            <div className="border-b px-4 py-2.5">
              <h2 className="text-[12px] font-semibold">Compound comparison</h2>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Only comparable within this job</p>
            </div>
            {compounds.length === 0 ? (
              <p className="px-4 py-5 text-[11px] text-muted-foreground">No results yet.</p>
            ) : (
              <ul className="divide-y">
                {compounds.map((entry) => (
                  <li key={entry.compound.id}>
                    <Link
                      href={`/projects/${project.id}/docking/${job.id}?c=${entry.compound.id}`}
                      className={`flex items-center justify-between gap-2 px-4 py-2 text-[11px] hover:bg-muted/30 ${selected?.compound.id === entry.compound.id ? "bg-primary/5" : ""}`}
                    >
                      <div className="min-w-0">
                        <p className="truncate">{entry.compound.name}</p>
                        <p className="font-mono text-[8px] text-muted-foreground">
                          {entry.compound.isControl ? "control" : "exploratory"}
                          {entry.referenceRmsd !== null ? ` · RMSD ${entry.referenceRmsd.toFixed(2)} Å` : ""}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums">{formatNumber(entry.best, 2)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selected?.pose?.interactionsJson && selected.pose.interactionsJson.length > 0 && (
            <div className="rounded-md border bg-card">
              <div className="border-b px-4 py-2.5">
                <h2 className="text-[12px] font-semibold">Contacts · mode 1</h2>
                <p className="mt-0.5 text-[10px] text-muted-foreground">Distance-based, not H-bond assignments</p>
              </div>
              <ul className="max-h-56 divide-y overflow-auto">
                {selected.pose.interactionsJson.slice(0, 12).map((contact) => (
                  <li key={`${contact.residue}-${contact.type}-${contact.ligandAtom}`} className="flex items-center justify-between px-4 py-1.5 font-mono text-[9px]">
                    <span>{contact.residue}</span>
                    <span className="text-muted-foreground">{contact.type.replace(/_/g, " ")}</span>
                    <span className="tabular-nums text-muted-foreground">{contact.distanceAngstrom} Å</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-md border bg-card p-4">
            <h2 className="text-[12px] font-semibold">Run record</h2>
            <dl className="mt-2 space-y-1.5 text-[10px]">
              {[
                ["Box centre", job.boxJson ? `${job.boxJson.center.x.toFixed(1)}, ${job.boxJson.center.y.toFixed(1)}, ${job.boxJson.center.z.toFixed(1)}` : "—"],
                ["Box size", job.boxJson ? `${job.boxJson.size.x.toFixed(0)} × ${job.boxJson.size.y.toFixed(0)} × ${job.boxJson.size.z.toFixed(0)} Å` : "—"],
                ["Box source", job.boxJson?.source.type === "co_crystal_ligand" ? `co-crystal ${job.boxJson.source.residue}` : "manual"],
                ["Seed", String(job.seed ?? "—")],
                ["Queue job", job.queueJobId ? job.queueJobId.slice(0, 8) : "—"],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-mono">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {queue && queue.events.length > 0 && (
            <div className="rounded-md border bg-card p-4">
              <h2 className="text-[12px] font-semibold">Queue events</h2>
              <ol className="mt-2 space-y-1.5">
                {queue.events.map((event) => (
                  <li key={event.id} className="flex items-start gap-2 font-mono text-[9px] text-muted-foreground">
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden />
                    <span>{event.message}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <ResearchDisclaimer>
            A pose is a hypothesis. Inspect the box, receptor preparation and contacts; do not
            rank compounds across incompatible runs.
          </ResearchDisclaimer>
        </aside>
      </div>

      {(job.warningJson?.length ?? 0) > 0 && (
        <div className="rounded-md border border-warning/30 bg-warning/5 p-4">
          <div className="flex items-center gap-2">
            <TriangleAlert className="size-4 text-warning" aria-hidden />
            <h2 className="text-[12px] font-medium">Stored warnings</h2>
          </div>
          <ul className="mt-2 space-y-1">
            {job.warningJson?.map((warning) => (
              <li key={warning} className="text-[10px] leading-5 text-muted-foreground">{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground">
        <Info className="size-3" aria-hidden />
        Interaction annotations are distance-based and do not assign protonation or bond order.
      </p>
    </div>
  );
}
