"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { ORGANISMS } from "@/lib/domain/types";
import { slugify } from "@/lib/ids";
import { projects } from "@/lib/schema";
import { requireAuth } from "@/lib/session";
import { projectInputSchema } from "@/lib/validation";

export interface ProjectFormState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

async function uniqueSlug(name: string) {
  const base = slugify(name) || "project";
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const [existing] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.slug, candidate))
      .limit(1);
    if (!existing) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createProjectAction(
  _previous: ProjectFormState,
  formData: FormData
): Promise<ProjectFormState> {
  const session = await requireAuth();
  const parsed = projectInputSchema.safeParse({
    name: formData.get("name"),
    researchQuestion: formData.get("researchQuestion"),
    organismTaxid: formData.get("organismTaxid"),
  });

  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const slug = await uniqueSlug(parsed.data.name);
  const [project] = await db
    .insert(projects)
    .values({
      ownerId: session.user.id,
      name: parsed.data.name,
      slug,
      researchQuestion: parsed.data.researchQuestion,
      organismTaxid: parsed.data.organismTaxid,
      organismName:
        ORGANISMS[parsed.data.organismTaxid as keyof typeof ORGANISMS] ?? "Homo sapiens",
      disclaimerAcknowledged: true,
    })
    .returning();

  if (!project) {
    return { error: "Could not create the project. Try again." };
  }

  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: "project.created",
    objectType: "project",
    objectId: project.id,
    metadata: { name: project.name },
  });

  revalidatePath("/projects");
  revalidatePath("/dashboard");
  redirect(`/projects/${project.id}`);
}

export async function updateProjectAction(projectId: string, formData: FormData) {
  const { project, session } = await requireProject(projectId);
  const parsed = projectInputSchema.partial().safeParse({
    name: formData.get("name") ?? project.name,
    researchQuestion: formData.get("researchQuestion") ?? project.researchQuestion,
    organismTaxid: formData.get("organismTaxid") ?? project.organismTaxid,
  });
  if (!parsed.success) return { ok: false as const, error: "Check the project fields." };

  await db
    .update(projects)
    .set({
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.researchQuestion ? { researchQuestion: parsed.data.researchQuestion } : {}),
      ...(parsed.data.organismTaxid
        ? {
            organismTaxid: parsed.data.organismTaxid,
            organismName:
              ORGANISMS[parsed.data.organismTaxid as keyof typeof ORGANISMS] ?? "Homo sapiens",
          }
        : {}),
    })
    .where(eq(projects.id, project.id));

  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: "project.updated",
    objectType: "project",
    objectId: project.id,
  });

  revalidatePath(`/projects/${project.id}`);
  return { ok: true as const };
}

export async function archiveProjectAction(projectId: string) {
  const { project, session } = await requireProject(projectId);
  await db
    .update(projects)
    .set({ status: project.status === "archived" ? "active" : "archived" })
    .where(eq(projects.id, project.id));
  await recordAudit({
    actorId: session.user.id,
    projectId: project.id,
    action: project.status === "archived" ? "project.restored" : "project.archived",
    objectType: "project",
    objectId: project.id,
  });
  revalidatePath("/projects");
  revalidatePath(`/projects/${project.id}`);
}

export async function deleteProjectAction(projectId: string) {
  const { project, session } = await requireProject(projectId);
  await db.delete(projects).where(eq(projects.id, project.id));
  await recordAudit({
    actorId: session.user.id,
    action: "project.deleted",
    objectType: "project",
    objectId: project.id,
    metadata: { name: project.name },
  });
  revalidatePath("/projects");
  redirect("/projects");
}
