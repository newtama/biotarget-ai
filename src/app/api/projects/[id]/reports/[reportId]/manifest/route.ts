import { headers } from "next/headers";
import { and, desc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { projects, reports } from "@/lib/schema";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; reportId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const { id, reportId } = await params;
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.ownerId, session.user.id)))
    .limit(1);
  if (!project) return new Response("Not found", { status: 404 });

  const [report] = reportId === "latest"
    ? await db
        .select()
        .from(reports)
        .where(eq(reports.projectId, project.id))
        .orderBy(desc(reports.createdAt))
        .limit(1)
    : await db
        .select()
        .from(reports)
        .where(and(eq(reports.id, reportId), eq(reports.projectId, project.id)))
        .limit(1);

  if (!report?.manifestJson) return new Response("Not found", { status: 404 });

  return new Response(JSON.stringify(report.manifestJson, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${project.slug}-manifest.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
