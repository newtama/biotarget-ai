import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { readArtifact } from "@/lib/artifacts";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { proteinStructures, projects } from "@/lib/schema";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; structureId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const { id, structureId } = await params;
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.ownerId, session.user.id)))
    .limit(1);
  if (!project) return new Response("Not found", { status: 404 });

  const [structure] = await db
    .select()
    .from(proteinStructures)
    .where(and(eq(proteinStructures.id, structureId), eq(proteinStructures.projectId, project.id)))
    .limit(1);
  if (!structure?.storageKey) return new Response("Not found", { status: 404 });

  try {
    const buffer = await readArtifact(structure.storageKey);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "chemical/x-pdb",
        "Content-Disposition": `inline; filename="${structure.pdbId ?? "structure"}.pdb"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("Artifact missing", { status: 410 });
  }
}
