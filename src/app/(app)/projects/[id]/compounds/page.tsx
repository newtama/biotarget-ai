import { Boxes, ExternalLink } from "lucide-react";
import { CompoundRole } from "@/components/projects/compound-role";
import { CompoundSearch } from "@/components/projects/compound-search";
import { ResearchDisclaimer } from "@/components/research/evidence";
import { EmptyState, SectionHeading } from "@/components/research/page";
import { requireProject } from "@/lib/authz";
import { formatNumber } from "@/lib/format";
import { getCompounds } from "@/lib/queries";

export const metadata = { title: "Compounds" };

export default async function CompoundsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id);
  const rows = await getCompounds(project.id);
  const controls = rows.filter((row) => row.isControl).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
      <div className="space-y-5">
        {rows.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No compounds curated"
            description="Search PubChem by name, CID, SMILES or InChIKey. Each record keeps its identity, source URL and duplicate check."
          />
        ) : (
          <section className="overflow-hidden rounded-md border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <SectionHeading
                title="Compound registry"
                description={`${rows.length} ${rows.length === 1 ? "compound" : "compounds"} · ${controls} ${
                  controls === 1 ? "control or reference" : "controls or references"
                }`}
              />
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
                InChIKey deduplication
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Compound</th>
                    <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Formula</th>
                    <th className="hidden px-3 py-2 text-right font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">MW</th>
                    <th className="hidden px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground lg:table-cell">InChIKey</th>
                    <th className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Role</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y bg-card">
                  {rows.map((row) => (
                    <tr key={row.id} className="align-top hover:bg-muted/20">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">{row.name}</span>
                          {row.sourceId && (
                            <a
                              href={`https://pubchem.ncbi.nlm.nih.gov/compound/${row.sourceId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-muted-foreground hover:text-primary"
                              aria-label={`PubChem ${row.sourceId}`}
                            >
                              <ExternalLink className="size-2.5" aria-hidden />
                            </a>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                          CID {row.sourceId ?? "—"} · {row.source}
                        </p>
                        {row.note && (
                          <p className="mt-1 max-w-xs text-[9px] leading-4 text-warning">{row.note}</p>
                        )}
                      </td>
                      <td className="hidden px-3 py-2.5 font-mono text-[10px] sm:table-cell">{row.formula ?? "—"}</td>
                      <td className="hidden px-3 py-2.5 text-right font-mono text-[10px] tabular-nums md:table-cell">
                        {row.molecularWeight ? formatNumber(row.molecularWeight, 1) : "—"}
                      </td>
                      <td className="hidden px-3 py-2.5 font-mono text-[9px] text-muted-foreground lg:table-cell">
                        {row.inchikey ?? "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider ${
                          row.isControl ? "border-evidence-predicted/40 bg-evidence-predicted/10 text-evidence-predicted" : "bg-muted/40 text-muted-foreground"
                        }`}>
                          {row.isControl ? (row.controlType ?? "control") : "exploratory"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <CompoundRole
                          projectId={project.id}
                          compoundId={row.id}
                          isControl={row.isControl}
                          controlType={row.controlType}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <ResearchDisclaimer>
          A favourable docking score does not make a compound a drug candidate or an
          inhibitor. Curcumin is a known assay-interference (PAINS) compound; docking does
          not address that liability.
        </ResearchDisclaimer>
      </div>

      <aside className="space-y-4">
        <div className="rounded-md border bg-card p-4">
          <SectionHeading title="Search PubChem" description="Name, CID, SMILES or InChIKey" />
          <div className="mt-3">
            <CompoundSearch projectId={project.id} />
          </div>
        </div>
        <div className="rounded-md border bg-muted/30 p-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            Identity rules
          </p>
          <ul className="mt-2 space-y-2 text-[10px] leading-5 text-muted-foreground">
            <li>Duplicates are detected by InChIKey; nothing is silently double-counted.</li>
            <li>Mark the co-crystal ligand as a control for redocking; mark a known inhibitor as a reference.</li>
            <li>Stereochemistry and protonation assumptions must be reviewed before docking.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
