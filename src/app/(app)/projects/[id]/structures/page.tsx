import Link from "next/link";
import { Download, ExternalLink, FlaskConical, Info } from "lucide-react";
import { StructureControls } from "@/components/projects/structure-controls";
import { StructureSearch } from "@/components/projects/structure-search";
import { MolViewer } from "@/components/research/mol-viewer";
import { EmptyState, SectionHeading } from "@/components/research/page";
import { Button } from "@/components/ui/button";
import { requireProject } from "@/lib/authz";
import { formatDate } from "@/lib/format";
import { shortHash } from "@/lib/ids";
import { getStructures } from "@/lib/queries";

export const metadata = { title: "Structures" };

const COMMON_LIGANDS = new Set(["HOH", "NAG", "GOL", "PO4", "NH4", "SO4", "CL", "NA", "MG", "ZN", "COH", "EDO", "PEG"]);

interface EntityRecord {
  entityId?: string;
  chainIds?: string[];
}

export default async function StructuresPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ s?: string; q?: string }>;
}) {
  const { id } = await params;
  const { s, q } = await searchParams;
  const { project } = await requireProject(id);
  const structures = await getStructures(project.id);
  const selected = structures.find((row) => row.id === s) ?? structures[0];
  const entities = (selected?.prepJson?.entities as EntityRecord[] | undefined) ?? [];
  const chains = [...new Set(entities.flatMap((entity) => entity.chainIds ?? []))];
  const ligands = selected?.ligandCodesJson ?? [];
  const ligand = ligands.find((code) => !COMMON_LIGANDS.has(code));

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
      <div className="space-y-5">
        {!selected ? (
          <EmptyState
            icon={FlaskConical}
            title="No structure selected"
            description="Search RCSB PDB for an experimental structure, then choose a chain. Predicted models are not mixed with experimental entries."
          />
        ) : (
          <>
            <section className="rounded-md border bg-card">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[15px] font-semibold">{selected.pdbId}</span>
                    {selected.method && (
                      <span className="rounded-sm border bg-muted/40 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
                        {selected.method}
                      </span>
                    )}
                    {selected.resolution !== null && (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {selected.resolution.toFixed(2)} Å
                      </span>
                    )}
                  </div>
                  <p className="mt-1 max-w-xl text-[12px] leading-5 text-muted-foreground">{selected.title}</p>
                  <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                    chain {selected.chainId ?? "—"} · {selected.organism ?? "organism not recorded"} · retrieved{" "}
                    {formatDate(selected.retrievalDate)} · SHA-256 {shortHash(selected.sha256, 10)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {selected.chainId && (
                    <StructureControls
                      projectId={project.id}
                      structureId={selected.id}
                      chainId={selected.chainId}
                      chains={chains.length ? chains : [selected.chainId]}
                    />
                  )}
                  <Button asChild size="sm" variant="outline">
                    <a href={`/api/projects/${project.id}/structures/${selected.id}/pdb`}>
                      <Download className="mr-1.5 size-3.5" aria-hidden /> Download PDB
                    </a>
                  </Button>
                </div>
              </div>

              <MolViewer
                pdbUrl={`/api/projects/${project.id}/structures/${selected.id}/pdb`}
                ligandCode={ligand ?? null}
                height={480}
                ariaLabel={`Structure ${selected.pdbId}`}
              />

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t px-4 py-2.5 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Info className="size-3" aria-hidden />
                  Cartoon: protein · sticks: {ligand ?? "no ligand highlighted"}
                </span>
                {selected.sourceUrl && (
                  <a href={selected.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary">
                    RCSB entry <ExternalLink className="size-2.5" aria-hidden />
                  </a>
                )}
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-md border bg-card p-4">
                <h2 className="text-[12px] font-semibold">Bound ligands</h2>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  Co-crystal components are useful for box definition and redocking controls.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ligands.map((code) => (
                    <span
                      key={code}
                      className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] ${
                        code === ligand ? "border-evidence-predicted/40 bg-evidence-predicted/10 text-evidence-predicted" : "bg-muted/40 text-muted-foreground"
                      }`}
                    >
                      {code}
                    </span>
                  ))}
                  {ligands.length === 0 && <span className="text-[11px] text-muted-foreground">None recorded.</span>}
                </div>
              </section>

              <section className="rounded-md border bg-card p-4">
                <h2 className="text-[12px] font-semibold">Preparation warnings</h2>
                <ul className="mt-2 space-y-1.5">
                  {(selected.warningsJson ?? []).map((warning) => (
                    <li key={warning} className="text-[10px] leading-5 text-muted-foreground">
                      {warning}
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {structures.length > 1 && (
              <section className="rounded-md border bg-card">
                <div className="border-b px-4 py-2.5">
                  <SectionHeading title="Project structures" description="Each entry keeps its chain and file hash" />
                </div>
                <ul className="divide-y">
                  {structures.map((structure) => (
                    <li key={structure.id}>
                      <Link
                        href={`/projects/${project.id}/structures?s=${structure.id}`}
                        className={`flex items-center justify-between gap-3 px-4 py-2 text-[11px] hover:bg-muted/30 ${structure.id === selected.id ? "bg-primary/5" : ""}`}
                      >
                        <span className="font-mono">
                          {structure.pdbId} <span className="text-muted-foreground">chain {structure.chainId}</span>
                        </span>
                        <span className="truncate text-muted-foreground">{structure.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      <aside className="space-y-4">
        <div className="rounded-md border bg-card p-4">
          <SectionHeading title="Search RCSB PDB" description="Experimental structures only" />
          <div className="mt-3">
            <StructureSearch projectId={project.id} defaultQuery={q ?? "PTGS2"} />
          </div>
        </div>
        <div className="rounded-md border bg-muted/30 p-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            Selection guidance
          </p>
          <ul className="mt-2 space-y-2 text-[10px] leading-5 text-muted-foreground">
            <li>Prefer a structure with the right construct, organism and co-crystal ligand for the question.</li>
            <li>Resolution is not a ranking. Method, missing residues and bound ligands matter.</li>
            <li>The selected chain and preparation decisions are stored with every docking job.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
