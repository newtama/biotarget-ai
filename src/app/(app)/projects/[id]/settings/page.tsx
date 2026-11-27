import { ProjectSettingsForm } from "@/components/projects/project-settings-form";
import { SectionHeading } from "@/components/research/page";
import { requireProject } from "@/lib/authz";

export const metadata = { title: "Project settings" };

export default async function ProjectSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProject(id);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SectionHeading
        title="Project settings"
        description="The question and organism are recorded with every new run. Existing runs keep the values they were created with."
      />
      <ProjectSettingsForm
        projectId={project.id}
        name={project.name}
        researchQuestion={project.researchQuestion}
        organismTaxid={project.organismTaxid}
        status={project.status}
      />
    </div>
  );
}
