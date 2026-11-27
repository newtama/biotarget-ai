import Link from "next/link";
import { ArrowRight, Download, FileText } from "lucide-react";
import { GenerateReportButton } from "@/components/projects/generate-report-button";
import { ResearchDisclaimer } from "@/components/research/evidence";
import { EmptyState } from "@/components/research/page";
import { Button } from "@/components/ui/button";
import { requireProject } from "@/lib/authz";
import { formatDateTime } from "@/lib/format";
import { getReports } from "@/lib/queries";
import { manifestChecksum } from "@/lib/science/manifest";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id);
  const rows = await getReports(project.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Reports &amp; manifests</h2>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-muted-foreground">
            A report is generated from immutable runs. The manifest records input hashes,
            provider versions, parameters and the scoring rubric; it is the reproducibility
            record, not a narrative summary.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={`/api/projects/${project.id}/reports/latest/manifest`}>
              <Download className="mr-1.5 size-3.5" aria-hidden /> Latest manifest
            </a>
          </Button>
          <GenerateReportButton projectId={project.id} />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No report exported"
          description="Run the evidence pipeline and a docking job, then generate a report. The manifest is stored privately with the project."
        />
      ) : (
        <div className="overflow-hidden rounded-md border">
          <table className="w-full text-[12px]">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Report</th>
                <th className="hidden px-4 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:table-cell">Generated</th>
                <th className="hidden px-4 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground md:table-cell">Runs</th>
                <th className="hidden px-4 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground lg:table-cell">Checksum</th>
                <th className="w-8 px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y bg-card">
              {rows.map((report) => {
                const checksum = report.manifestJson ? manifestChecksum(report.manifestJson) : null;
                return (
                  <tr key={report.id} className="group hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <Link href={`/projects/${project.id}/reports/${report.id}`} className="font-medium hover:text-primary">
                        Report {report.id.slice(0, 8)}
                      </Link>
                      <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                        {report.format.toUpperCase()} · {report.manifestJson?.schemaVersion ?? "manifest"}
                      </p>
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-[10px] text-muted-foreground sm:table-cell">
                      {formatDateTime(report.createdAt)}
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-[10px] md:table-cell">
                      {report.manifestJson?.runs.length ?? 0}
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-[9px] text-muted-foreground lg:table-cell">
                      {checksum ? `${checksum.slice(0, 16)}…` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/projects/${project.id}/reports/${report.id}`} aria-label="Open report">
                        <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ResearchDisclaimer>
        Reports are research records. They include limitations and provenance; they are not
        clinical advice and do not establish efficacy or safety.
      </ResearchDisclaimer>
    </div>
  );
}
