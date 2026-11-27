import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, FolderKanban, Plus } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/research/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { projects } from "@/lib/schema";
import { requireAuth } from "@/lib/session";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const session = await requireAuth();
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.ownerId, session.user.id))
    .orderBy(desc(projects.updatedAt));

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        eyebrow="Workspace"
        title="Projects"
        description="Each project holds its own inputs, runs, structures, compounds, docking jobs and reports."
        actions={
          <Button asChild>
            <Link href="/projects/new">
              <Plus className="mr-1.5 size-4" aria-hidden /> New project
            </Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          className="mt-8"
          icon={FolderKanban}
          title="No projects yet"
          description="Start with a gene list, a DEG table, or inspect the seeded COX-2 case study to see the whole workflow first."
          action={
            <div className="flex gap-2">
              <Button asChild size="sm">
                <Link href="/projects/new">Create a project</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/demo">Open the case study</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="mt-6 overflow-hidden rounded-md border">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Project</th>
                <th className="hidden px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground md:table-cell">Organism</th>
                <th className="hidden px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground sm:table-cell">Status</th>
                <th className="hidden px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground lg:table-cell">Updated</th>
                <th className="w-8 px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y bg-card">
              {rows.map((project) => (
                <tr key={project.id} className="group hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Link href={`/projects/${project.id}`} className="block">
                      <span className="font-medium">{project.name}</span>
                      <span className="mt-0.5 block max-w-xl truncate text-[11px] text-muted-foreground">
                        {project.researchQuestion}
                      </span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-3 text-[11px] text-muted-foreground md:table-cell">
                    {project.organismName}
                    <span className="ml-1 font-mono text-[9px]">{project.organismTaxid}</span>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <Badge variant={project.status === "active" ? "secondary" : "outline"} className="font-mono text-[9px] uppercase">
                      {project.status}
                    </Badge>
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-[10px] text-muted-foreground lg:table-cell">
                    {formatDate(project.updatedAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/projects/${project.id}`} aria-label={`Open ${project.name}`}>
                      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
