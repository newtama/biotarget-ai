import Link from "next/link";
import { ArrowRight, FlaskConical, Move3d, Boxes } from "lucide-react";
import { DockingForm, type StructureOption } from "@/components/projects/docking-form";
import { ResearchDisclaimer, StatusChip } from "@/components/research/evidence";
import { MolViewer } from "@/components/research/mol-viewer";
import { EmptyState, SectionHeading } from "@/components/research/page";
import { readArtifact } from "@/lib/artifacts";
import { requireProject } from "@/lib/authz";
import { formatDateTime } from "@/lib/format";
import { getCompounds, getDockingJobs, getStructures } from "@/lib/queries";
import { deriveBoxFromPdb, listPdbLigands } from "@/lib/science/pdb";

export const metadata = { title: "Docking" };

export default async function DockingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id);
  const [structures, compounds, jobs] = await Promise.all([
    getStructures(project.id),
    getCompounds(project.id),
    getDockingJobs(project.id),
  ]);

  const structureOptions: StructureOption[] = [];
  for (const structure of structures.slice(0, 4)) {
    if (!structure.storageKey) continue;
    try {
      const pdb = (await readArtifact(structure.storageKey)).toString("utf8");
      const ligands = listPdbLigands(pdb)
        .map((ligand) => {
          const box = deriveBoxFromPdb(pdb, structure.chainId ?? ligand.chain, ligand.code);
          return box ? { code: ligand.code, box } : null;
        })
        .filter((entry): entry is { code: string; box: NonNullable<ReturnType<typeof deriveBoxFromPdb>> } => Boolean(entry))
        .slice(0, 4);
      structureOptions.push({
        id: structure.id,
        pdbId: structure.pdbId,
        chainId: structure.chainId,
        title: structure.title,
        ligands,
      });
    } catch {
      structureOptions.push({
        id: structure.id,
        pdbId: structure.pdbId,
        chainId: structure.chainId,
        title: structure.title,
        ligands: [],
      });
    }
  }

  const first = structureOptions[0];
  const firstLigand = first?.ligands[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Docking studio</h2>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-muted-foreground">
            Prepare the receptor, define the search box and run AutoDock Vina in an isolated
            worker. Every parameter, seed and pose is stored with the job.
          </p>
        </div>
        <ResearchDisclaimer className="max-w-md">
          Vina scores are not binding affinities. Compare only within this receptor preparation,
          box and parameter set.
        </ResearchDisclaimer>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <div className="space-y-5">
          {first && firstLigand ? (
            <section className="rounded-md border bg-card p-3">
              <div className="mb-2 flex items-center justify-between">
                <SectionHeading
                  title={`${first.pdbId} · chain ${first.chainId}`}
                  description={`Search box from ${firstLigand.code}; teal wireframe`}
                />
                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  {firstLigand.box.size.x.toFixed(0)} × {firstLigand.box.size.y.toFixed(0)} ×{" "}
                  {firstLigand.box.size.z.toFixed(0)} Å
                </span>
              </div>
              <MolViewer
                pdbUrl={`/api/projects/${project.id}/structures/${first.id}/pdb`}
                ligandCode={firstLigand.code}
                box={firstLigand.box}
                height={420}
                ariaLabel="Receptor with binding box"
              />
            </section>
          ) : (
            <EmptyState
              icon={FlaskConical}
              title="Select a structure first"
              description="The docking studio needs a receptor PDB and a co-crystal ligand (or a manual box)."
              action={
                <Link href={`/projects/${project.id}/structures`} className="text-[11px] text-primary">
                  Open structures →
                </Link>
              }
            />
          )}

          <section className="overflow-hidden rounded-md border">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <SectionHeading title="Docking jobs" description="Queue state, engine and parameters" />
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
                {jobs.length} total
              </span>
            </div>
            {jobs.length === 0 ? (
              <p className="px-4 py-6 text-[11px] text-muted-foreground">No docking jobs yet.</p>
            ) : (
              <table className="w-full text-[11px]">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Job</th>
                    <th className="px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Status</th>
                    <th className="hidden px-3 py-2 text-right font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Ligands</th>
                    <th className="hidden px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">Created</th>
                    <th className="w-8 px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {jobs.map((job) => (
                    <tr key={job.id} className="group hover:bg-muted/20">
                      <td className="px-3 py-2 font-mono text-[10px]">{job.id.slice(0, 8)}</td>
                      <td className="px-3 py-2"><StatusChip status={job.status} /></td>
                      <td className="hidden px-3 py-2 text-right font-mono text-[10px] sm:table-cell">{job.compoundCount}</td>
                      <td className="hidden px-3 py-2 font-mono text-[9px] text-muted-foreground md:table-cell">{formatDateTime(job.createdAt)}</td>
                      <td className="px-3 py-2 text-right">
                        <Link href={`/projects/${project.id}/docking/${job.id}`} aria-label="Open docking job">
                          <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="rounded-md border bg-card p-4">
          <SectionHeading title="Configure run" description="Receptor, ligands, box and engine parameters" />
          {structures.length === 0 || compounds.length === 0 ? (
            <div className="mt-4 space-y-3">
              <p className="text-[11px] leading-5 text-muted-foreground">
                Two prerequisites are required before docking.
              </p>
              <ul className="space-y-2 text-[11px]">
                <li className="flex items-center justify-between rounded-sm border px-2.5 py-2">
                  <span className="inline-flex items-center gap-1.5"><FlaskConical className="size-3.5" aria-hidden /> Structure</span>
                  {structures.length > 0 ? <span className="text-success">ready</span> : <Link href={`/projects/${project.id}/structures`} className="text-primary">select →</Link>}
                </li>
                <li className="flex items-center justify-between rounded-sm border px-2.5 py-2">
                  <span className="inline-flex items-center gap-1.5"><Boxes className="size-3.5" aria-hidden /> Compounds</span>
                  {compounds.length > 0 ? <span className="text-success">ready</span> : <Link href={`/projects/${project.id}/compounds`} className="text-primary">curate →</Link>}
                </li>
              </ul>
            </div>
          ) : (
            <div className="mt-4">
              <DockingForm
                projectId={project.id}
                structures={structureOptions}
                compounds={compounds.map((compound) => ({
                  id: compound.id,
                  name: compound.name,
                  formula: compound.formula,
                  isControl: compound.isControl,
                }))}
              />
            </div>
          )}
          <p className="mt-4 flex items-center gap-1.5 border-t pt-3 font-mono text-[9px] text-muted-foreground">
            <Move3d className="size-3" aria-hidden /> AutoDock Vina 1.2.7 · Meeko 0.8 · RDKit
          </p>
        </aside>
      </div>
    </div>
  );
}
