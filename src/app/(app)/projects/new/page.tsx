import Link from "next/link";
import { ArrowLeft, Database, GitBranch, Move3d } from "lucide-react";
import { NewProjectForm } from "@/components/projects/new-project-form";
import { PageHeader } from "@/components/research/page";
import { Button } from "@/components/ui/button";

export const metadata = { title: "New project" };

export default function NewProjectPage() {
  return (
    <div className="mx-auto max-w-[960px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        eyebrow="New project"
        title="Start with a question"
        description="The question, organism and inputs are recorded with every run. You can change the question later; the provenance stays."
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/projects">
              <ArrowLeft className="mr-1.5 size-3.5" aria-hidden /> Projects
            </Link>
          </Button>
        }
      />

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-md border bg-card p-5 sm:p-6">
          <NewProjectForm />
        </div>
        <aside className="space-y-5">
          <div className="rounded-md border bg-muted/30 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              What happens next
            </p>
            <ol className="mt-3 space-y-3">
              {[
                { icon: Database, title: "Import", body: "Paste identifiers or upload a gene list / DEG table. Nothing is analysed until the preview is confirmed." },
                { icon: GitBranch, title: "Evidence", body: "Map identifiers, run STRING and Reactome, and inspect the ranking with its coverage." },
                { icon: Move3d, title: "Structure & docking", body: "Choose a PDB chain, curate compounds, define the box and run Vina in a worker." },
              ].map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-sm border bg-background font-mono text-[10px]">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[12px] font-medium">{step.title}</p>
                    <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-md border p-4">
            <p className="text-[12px] font-medium">No data yet?</p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              Open the seeded COX-2 case study first. It is read-only and shows a complete,
              reproducible run end to end.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-3">
              <Link href="/demo">Inspect the case study</Link>
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
