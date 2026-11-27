import { Download, FileText, GitBranch, Upload } from "lucide-react";
import { ImportWizard } from "@/components/projects/import-wizard";
import { MappingActions } from "@/components/projects/mapping-actions";
import { EvidenceBadge, SourceRef, StatusChip } from "@/components/research/evidence";
import { EmptyState, SectionHeading } from "@/components/research/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireProject } from "@/lib/authz";
import { formatBytes, formatDate, formatNumber } from "@/lib/format";
import { shortHash as hashPrefix } from "@/lib/ids";
import { getLatestAsset, getLatestRun, getMappings, getMappingCounts } from "@/lib/queries";

export const metadata = { title: "Data & mapping" };

const statusVariant = {
  accepted: "secondary",
  ambiguous: "outline",
  unmapped: "outline",
  excluded: "destructive",
} as const;

export default async function DataPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id);
  const [asset, run, counts] = await Promise.all([
    getLatestAsset(project.id),
    getLatestRun(project.id, "mapping"),
    getMappingCounts(project.id),
  ]);
  const mappings = asset ? await getMappings(project.id, asset.id) : [];
  const hasExpression = mappings.some((row) => row.adjustedPValue !== null && row.log2FoldChange !== null);

  return (
    <div className="grid gap-6 xl:grid-cols-[1.55fr_0.85fr]">
      <div className="space-y-6">
        {!asset ? (
          <EmptyState
            icon={Upload}
            title="Import your first dataset"
            description="Paste gene symbols, upload a CSV/TSV gene list, or bring a differential-expression table with log2 fold-change and adjusted p-values."
            action={<span className="text-[11px] text-muted-foreground">Use the import panel to add identifiers.</span>}
          />
        ) : (
          <>
            <section className="rounded-md border bg-card">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="size-4 text-muted-foreground" aria-hidden />
                    <h2 className="text-[13px] font-semibold">{asset.filename}</h2>
                    <Badge variant="outline" className="font-mono text-[9px] uppercase">
                      {asset.assetType === "deg_table" ? "DEG table" : "gene list"}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                    SHA-256 {hashPrefix(asset.sha256, 16)} · {formatBytes(asset.sizeBytes)} ·{" "}
                    imported {formatDate(asset.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild size="sm" variant="outline">
                    <a href={`/api/projects/${project.id}/mappings/export`}>
                      <Download className="mr-1.5 size-3.5" aria-hidden /> Export CSV
                    </a>
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 divide-x border-b sm:grid-cols-4">
                {[
                  ["Accepted", counts.accepted ?? 0, "text-success"],
                  ["Ambiguous", counts.ambiguous ?? 0, "text-warning"],
                  ["Unmapped", counts.unmapped ?? 0, "text-muted-foreground"],
                  ["Excluded", counts.excluded ?? 0, "text-destructive"],
                ].map(([label, value, color]) => (
                  <div key={label as string} className="px-4 py-2.5">
                    <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
                    <p className={`mt-0.5 font-mono text-lg tabular-nums ${color as string}`}>{value as number}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <EvidenceBadge kind="observed" /> source identifiers
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <EvidenceBadge kind="computed" /> MyGene.info mapping
                </span>
                {run && (
                  <span className="inline-flex items-center gap-2">
                    run <span className="font-mono">{run.id.slice(0, 8)}</span>
                    <StatusChip status={run.status} />
                  </span>
                )}
                {run?.provenanceJson?.[0] && (
                  <SourceRef
                    label={`MyGene · ${formatDate(run.provenanceJson[0].retrievedAt)}`}
                    provider={run.provenanceJson[0].provider}
                    retrievedAt={formatDate(run.provenanceJson[0].retrievedAt)}
                    sourceUrl={run.provenanceJson[0].sourceUrl}
                    detail="Identifier records are cached with the project; mapping decisions are stored as rows."
                  />
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-md border">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <SectionHeading
                  title="Mapping review"
                  description="Ambiguous one-to-many mappings require a decision before they enter analysis."
                />
                <span className="font-mono text-[10px] text-muted-foreground">
                  {mappings.length} rows
                </span>
              </div>
              <div className="scrollbar-thin max-h-[640px] overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 z-10 bg-muted text-left">
                    <tr>
                      <th className="px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground">Input</th>
                      <th className="px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground">Normalized</th>
                      <th className="hidden px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Entrez</th>
                      {hasExpression && (
                        <>
                          <th className="hidden px-3 py-2 text-right font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground md:table-cell">log2FC</th>
                          <th className="hidden px-3 py-2 text-right font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground md:table-cell">adj. p</th>
                        </>
                      )}
                      <th className="px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground">Status</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-card">
                    {mappings.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/20">
                        <td className="px-3 py-2 font-mono text-[11px]">{row.inputIdentifier}</td>
                        <td className="px-3 py-2">
                          <span className="font-mono text-[11px] font-medium">{row.normalizedSymbol ?? "—"}</span>
                          {row.note && <span className="mt-0.5 block text-[10px] text-muted-foreground">{row.note}</span>}
                        </td>
                        <td className="hidden px-3 py-2 font-mono text-[10px] text-muted-foreground sm:table-cell">
                          {row.entrezId ?? "—"}
                        </td>
                        {hasExpression && (
                          <>
                            <td className="hidden px-3 py-2 text-right font-mono text-[10px] tabular-nums md:table-cell">
                              {row.log2FoldChange !== null ? formatNumber(row.log2FoldChange, 2) : "—"}
                            </td>
                            <td className="hidden px-3 py-2 text-right font-mono text-[10px] tabular-nums md:table-cell">
                              {row.adjustedPValue !== null ? row.adjustedPValue.toExponential(1) : "—"}
                            </td>
                          </>
                        )}
                        <td className="px-3 py-2">
                          <Badge variant={statusVariant[row.mappingStatus]} className="font-mono text-[9px] uppercase">
                            {row.mappingStatus}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <MappingActions projectId={project.id} mappingId={row.id} status={row.mappingStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>

      <aside className="space-y-4">
        <div className="rounded-md border bg-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Upload className="size-4 text-primary" aria-hidden />
            <h2 className="text-[13px] font-semibold">Import dataset</h2>
          </div>
          <ImportWizard projectId={project.id} />
        </div>

        <div className="rounded-md border bg-muted/30 p-4">
          <div className="flex items-center gap-2">
            <GitBranch className="size-3.5 text-muted-foreground" aria-hidden />
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
              Data-type rules
            </p>
          </div>
          <ul className="mt-2.5 space-y-2 text-[11px] leading-5 text-muted-foreground">
            <li>A gene list supports evidence exploration, not differential expression.</li>
            <li>A DEG table must carry its own log2 fold-change and adjusted p-value; p-values are not recomputed.</li>
            <li>Raw counts and normalised matrices are not accepted by this release.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
