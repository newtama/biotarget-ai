import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects } from "@/lib/schema";
import { requireAuth } from "@/lib/session";

export async function requireProject(projectId: string) {
  const session = await requireAuth();
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, session.user.id)))
    .limit(1);

  if (!project) notFound();
  return { project, session };
}

export async function requireProjectBySlug(slug: string) {
  const session = await requireAuth();
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.slug, slug), eq(projects.ownerId, session.user.id)))
    .limit(1);

  if (!project) notFound();
  return { project, session };
}

export async function getDemoProject() {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.isDemo, true))
    .limit(1);
  return project ?? null;
}

export async function requireOwnedProject(projectId: string, userId: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, userId)))
    .limit(1);
  return project ?? null;
}
