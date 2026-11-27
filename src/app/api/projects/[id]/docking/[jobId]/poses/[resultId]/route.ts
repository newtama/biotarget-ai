import { headers } from "next/headers";
import { readFile } from "fs/promises";
import { join } from "path";
import { and, eq } from "drizzle-orm";
import { readArtifact } from "@/lib/artifacts";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { compounds, dockingJobs, dockingResults, projects } from "@/lib/schema";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; jobId: string; resultId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const { id, jobId, resultId } = await params;
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.ownerId, session.user.id)))
    .limit(1);
  if (!project) return new Response("Not found", { status: 404 });

  const [result] = await db
    .select({ result: dockingResults, job: dockingJobs })
    .from(dockingResults)
    .innerJoin(dockingJobs, eq(dockingResults.jobId, dockingJobs.id))
    .innerJoin(compounds, eq(dockingResults.compoundId, compounds.id))
    .where(
      and(
        eq(dockingResults.id, resultId),
        eq(dockingResults.jobId, jobId),
        eq(dockingJobs.projectId, project.id)
      )
    )
    .limit(1);

  if (!result?.result.poseStorageKey) return new Response("Not found", { status: 404 });
  const key = result.result.poseStorageKey;

  try {
    const buffer = key.startsWith("public:")
      ? await readFile(join(process.cwd(), "public", key.slice("public:".length)))
      : await readArtifact(key);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "chemical/x-sdf",
        "Content-Disposition": "inline",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("Artifact missing", { status: 410 });
  }
}
