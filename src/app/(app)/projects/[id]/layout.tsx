import Link from "next/link";
import { ChevronRight, Settings2 } from "lucide-react";
import { ProjectTabs } from "@/components/app/project-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireProject } from "@/lib/authz";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { project } = await requireProject(id);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-12 pt-5 sm:px-6 lg:px-8">
      <div className="print:hidden">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Link href="/projects" className="hover:text-foreground">Projects</Link>
          <ChevronRight className="size-3" aria-hidden />
          <span className="truncate text-foreground">{project.name}</span>
        </nav>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{project.name}</h1>
              <Badge variant={project.status === "active" ? "secondary" : "outline"} className="font-mono text-[9px] uppercase">
                {project.status}
              </Badge>
            </div>
            <p className="mt-1 max-w-3xl text-[12px] leading-5 text-muted-foreground">
              {project.researchQuestion}
            </p>
            <p className="mt-1 font-mono text-[10px] text-muted-foreground">
              {project.organismName} · taxon {project.organismTaxid} · project {project.id.slice(0, 8)}
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="self-start">
            <Link href={`/projects/${project.id}/settings`}>
              <Settings2 className="mr-1.5 size-3.5" aria-hidden /> Project settings
            </Link>
          </Button>
        </div>

        <div className="mt-4">
          <ProjectTabs projectId={project.id} />
        </div>
      </div>
      <div className="pt-6">{children}</div>
    </div>
  );
}
