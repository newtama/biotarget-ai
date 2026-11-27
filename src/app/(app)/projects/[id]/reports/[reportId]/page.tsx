import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, lte } from "drizzle-orm";
import { ArrowLeft, Download } from "lucide-react";
import { PrintButton } from "@/components/research/print-button";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { DEFAULT_SCORING } from "@/lib/domain/types";
import { formatDate, formatNumber, formatPValue, formatPercent, formatScore } from "@/lib/format";
import { dockingJobs, dockingResults, compounds, pathwayResults, reports, targetRankings } from "@/lib/schema";
import { manifestChecksum } from "@/lib/science/manifest";

export const metadata = { title: "Report" };

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string; reportId: string }>;
}) {
  const { id, reportId } = await params;
  const { project } = await requireProject(id);
  const [report] = await db
    .select()
    .from(reports)
    .where(and(eq(reports.id, reportId), eq(reports.projectId, project.id)))
    .limit(1);
  if (!report?.manifestJson) notFound();
  const manifest = report.manifestJson;

  const rankingRun = manifest.runs.find((run) => run.type === "ranking");
  const pathwayRun = manifest.runs.find((run) => run.type === "pathway");
  const [rankings, pathways, dockingJob] = await Promise.all([
    rankingRun
      ? db.select().from(targetRankings).where(eq(targetRankings.runId, rankingRun.id)).orderBy(targetRankings.rank)
      : Promise.resolve([]),
    pathwayRun
      ? db.select().from(pathwayResults).where(eq(pathwayResults.runId, pathwayRun.id)).orderBy(pathwayResults.adjustedPValue).limit(12)
      : Promise.resolve([]),
    db
      .select()
      .from(dockingJobs)
      .where(and(eq(dockingJobs.projectId, project.id), lte(dockingJobs.createdAt, report.createdAt)))
      .orderBy(desc(dockingJobs.createdAt))
      .limit(1),
  ]);

  let dockingRows: Array<{ compound: string; best: number; modes: number; rmsd: number | null }> = [];
  if (dockingJob[0] && dockingJob[0].status !== "queued") {
    const rows = await db
      .select({ result: dockingResults, compound: compounds })
      .from(dockingResults)
      .innerJoin(compounds, eq(dockingResults.compoundId, compounds.id))
      .where(eq(dockingResults.jobId, dockingJob[0].id));
    const grouped = new Map<string, { compound: string; best: number; modes: number; rmsd: number | null }>();
    for (const row of rows) {
      const current = grouped.get(row.compound.id);
      if (!current) {
        grouped.set(row.compound.id, {
          compound: row.compound.name,
          best: row.result.affinity,
          modes: 1,
          rmsd: row.result.referenceRmsd ?? null,
        });
      } else {
        current.best = Math.min(current.best, row.result.affinity);
        current.modes += 1;
        if (row.result.referenceRmsd !== null) current.rmsd = row.result.referenceRmsd;
      }
    }
    dockingRows = [...grouped.values()].sort((a, b) => a.best - b.best);
  }

  const checksum = manifestChecksum(manifest);
  const weights = manifest.scoring.weights ?? DEFAULT_SCORING.weights;

  return (
    <article className="mx-auto max-w-[880px]">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/projects/${project.id}/reports`} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3" aria-hidden /> Reports
        </Link>
        <div className="flex items-center gap-2">
          <a
            href={`/api/projects/${project.id}/reports/${report.id}/manifest`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[11px] hover:bg-muted"
          >
            <Download className="size-3.5" aria-hidden /> Manifest JSON
          </a>
          <PrintButton />
        </div>
      </div>

      <div className="rounded-md border bg-card p-6 print:border-0 print:p-0 sm:p-10">
        <header className="border-b pb-6">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-primary">
                BioTarget AI · Research report
              </p>
              <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.02em]">
                {manifest.project.name}
              </h1>
              <p className="mt-2 max-w-2xl text-[13px] leading-6 text-muted-foreground">
                {project.researchQuestion}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Generated</p>
              <p className="mt-1 font-mono text-[11px]">{formatDate(manifest.generatedAt)}</p>
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Organism</p>
              <p className="font-mono text-[11px]">{manifest.project.organism}</p>
            </div>
          </div>
          <dl className="mt-6 grid gap-3 sm:grid-cols-4">
            {[
              ["Report", report.id.slice(0, 8)],
              ["Runs", String(manifest.runs.length)],
              ["Manifest", "1.0"],
              ["Checksum", checksum.slice(0, 12)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="font-mono text-[8px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-mono text-[10px]">{value}</dd>
              </div>
            ))}
          </dl>
        </header>

        <section className="prose-research mt-8">
          <h2>1. Question and scope</h2>
          <p>
            This report records a computational workflow for the question above. All results
            are exploratory. Docking scores are scoring-function outputs, not experimental
            binding affinities, and no result here establishes biological activity, selectivity,
            mechanism, safety, or clinical benefit.
          </p>

          <h2>2. Inputs</h2>
          <table>
            <thead>
              <tr><th>File</th><th>SHA-256</th><th>Bytes</th><th>Source</th></tr>
            </thead>
            <tbody>
              {manifest.assets.map((asset) => (
                <tr key={asset.id}>
                  <td>{asset.filename}</td>
                  <td className="font-mono text-[10px]">{asset.sha256.slice(0, 20)}…</td>
                  <td className="text-right font-mono">{formatNumber(asset.bytes, 0)}</td>
                  <td className="text-[11px]">{asset.sourceUri ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>3. Methods and versions</h2>
          <table>
            <thead>
              <tr><th>Run</th><th>Status</th><th>Input hash</th><th>Finished</th></tr>
            </thead>
            <tbody>
              {manifest.runs.map((run) => (
                <tr key={run.id}>
                  <td className="capitalize">{run.type.replace(/_/g, " ")}</td>
                  <td>{run.status}</td>
                  <td className="font-mono text-[10px]">{run.inputHash ? `${run.inputHash.slice(0, 16)}…` : "—"}</td>
                  <td className="font-mono text-[10px]">{run.finishedAt ? formatDate(run.finishedAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Providers and versions:{" "}
            {Object.entries(manifest.providerVersions).map(([provider, version]) => `${provider} ${version}`).join(" · ")}.
            Scoring rubric <strong>{manifest.scoring.name}</strong> ({manifest.scoring.version}) with weights
            expression {formatPercent(weights.expression)}, pathway {formatPercent(weights.pathway)},
            network {formatPercent(weights.network)}, literature {formatPercent(weights.literature)}.
            Missing components reduce coverage rather than being imputed.
          </p>

          <h2>4. Results</h2>
          {rankings.length > 0 ? (
            <>
              <h3>4.1 Target ranking</h3>
              <table>
                <thead>
                  <tr><th>Rank</th><th>Gene</th><th>Score</th><th>Coverage</th><th>Components</th></tr>
                </thead>
                <tbody>
                  {rankings.slice(0, 15).map((target) => (
                    <tr key={target.id}>
                      <td className="font-mono">{target.rank}</td>
                      <td className="font-mono">{target.geneSymbol}</td>
                      <td className="text-right font-mono">{formatScore(target.totalScore)}</td>
                      <td className="text-right font-mono">{formatPercent(target.evidenceCoverage)}</td>
                      <td className="font-mono text-[10px]">
                        {Object.entries(target.componentScoresJson ?? {})
                          .map(([key, value]) => `${key} ${formatScore(value)}`)
                          .join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p>No target ranking was stored for this report.</p>
          )}

          {pathways.length > 0 && (
            <>
              <h3>4.2 Pathway enrichment</h3>
              <table>
                <thead>
                  <tr><th>Pathway</th><th>ID</th><th>FDR</th><th>Hits</th></tr>
                </thead>
                <tbody>
                  {pathways.map((pathway) => (
                    <tr key={pathway.id}>
                      <td>{pathway.name}</td>
                      <td className="font-mono text-[10px]">{pathway.pathwayId}</td>
                      <td className="text-right font-mono">{formatPValue(pathway.adjustedPValue)}</td>
                      <td className="text-right font-mono">{pathway.hitCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {dockingRows.length > 0 && (
            <>
              <h3>4.3 Docking summary</h3>
              <p>
                Receptor: {dockingJob[0]?.boxJson?.source.type === "co_crystal_ligand" ? `5KIR chain ${dockingJob[0].boxJson.source.chain}` : "selected structure"} ·
                engine {dockingJob[0]?.engine} {dockingJob[0]?.engineVersion} ·
                seed {dockingJob[0]?.seed} · box {dockingJob[0]?.boxJson?.size.x.toFixed(0)} ×{" "}
                {dockingJob[0]?.boxJson?.size.y.toFixed(0)} × {dockingJob[0]?.boxJson?.size.z.toFixed(0)} Å.
              </p>
              <table>
                <thead>
                  <tr><th>Compound</th><th>Best score (kcal/mol)</th><th>Poses</th><th>Control RMSD</th></tr>
                </thead>
                <tbody>
                  {dockingRows.map((row) => (
                    <tr key={row.compound}>
                      <td>{row.compound}</td>
                      <td className="text-right font-mono">{formatNumber(row.best, 2)}</td>
                      <td className="text-right font-mono">{row.modes}</td>
                      <td className="text-right font-mono">{row.rmsd !== null ? `${formatNumber(row.rmsd, 2)} Å` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <h2>5. Limitations and caveats</h2>
          <ul>
            <li>The composite score is a transparent rubric, not a trained model or a probability.</li>
            <li>STRING edges are associations; they are not direct physical binding events.</li>
            <li>Vina scores are not Kd, IC50, Ki, or proof of inhibition; compare only within one preparation and box.</li>
            <li>Contact annotations are distance-based and do not assign protonation or bond order.</li>
            <li>A curated gene list does not establish differential expression; expression evidence is omitted when absent.</li>
            <li>Curcumin is a known assay-interference (PAINS) compound; docking does not address that liability.</li>
            <li>No experimental validation, selectivity assessment, ADMET prediction, or safety analysis is included.</li>
          </ul>

          <h2>6. References</h2>
          <ul className="text-[13px]">
            <li>STRING v{manifest.providerVersions.string ?? "12.5"} — https://string-db.org/ (CC BY 4.0).</li>
            <li>Reactome Analysis Service — https://reactome.org/ (CC0).</li>
            <li>RCSB PDB — https://www.rcsb.org/ (entry-specific terms; attribution required).</li>
            <li>PubChem PUG REST — https://pubchem.ncbi.nlm.nih.gov/.</li>
            <li>Europe PMC — https://europepmc.org/.</li>
            <li>Eberhardt et al., AutoDock Vina 1.2.0, J. Chem. Inf. Model. (2021), DOI 10.1021/acs.jcim.1c00203.</li>
            <li>Meeko 0.8.0 and RDKit — https://github.com/forlilab/Meeko, https://www.rdkit.org/.</li>
          </ul>

          <h2>Appendix · Manifest</h2>
          <p className="font-mono text-[11px]">
            Schema {manifest.schemaVersion} · checksum {checksum} · environment {manifest.environment.app}, Node {manifest.environment.node}, {manifest.environment.platform}.
            The machine-readable manifest attached to this report is the authoritative record of inputs, versions, parameters and artefact hashes.
          </p>
        </section>

        <footer className="mt-10 border-t pt-4">
          <p className="text-[10px] leading-5 text-muted-foreground">
            Generated by BioTarget AI. Research use only. Computational predictions are
            exploratory and require independent experimental validation.
          </p>
        </footer>
      </div>
    </article>
  );
}
