"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { searchCompounds } from "@/lib/providers/pubchem";
import { compounds } from "@/lib/schema";

export async function searchCompoundsAction(
  projectId: string,
  query: string,
  queryType: "name" | "cid" | "smiles" | "inchikey" = "name"
) {
  await requireProject(projectId);
  const trimmed = query.trim();
  if (trimmed.length < 2) return { ok: false as const, error: "Enter a name, CID, SMILES or InChIKey." };
  try {
    const result = await searchCompounds(trimmed, { queryType });
    return { ok: true as const, compounds: result.data.compounds };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "PubChem search failed.",
    };
  }
}

export async function addCompoundAction(projectId: string, cid: string) {
  const { project, session } = await requireProject(projectId);
  try {
    const result = await searchCompounds(cid, { queryType: "cid" });
    const record = result.data.compounds[0];
    if (!record) return { ok: false as const, error: "PubChem record not found." };

    const skeleton = record.inchikey?.split("-")[0];
    if (skeleton) {
      const existing = await db
        .select({ id: compounds.id, name: compounds.name })
        .from(compounds)
        .where(and(eq(compounds.projectId, project.id), eq(compounds.inchikey, record.inchikey)))
        .limit(1);
      if (existing[0]) {
        return {
          ok: false as const,
          error: `${existing[0].name} already exists in this project (same InChIKey).`,
        };
      }
    }

    const [row] = await db
      .insert(compounds)
      .values({
        projectId: project.id,
        source: "pubchem",
        sourceId: record.cid,
        name: record.name,
        inchikey: record.inchikey,
        isomericSmiles: record.isomericSmiles,
        formula: record.formula,
        molecularWeight: record.molecularWeight,
        propertiesJson: {
          canonicalSmiles: record.canonicalSmiles,
          sourceUrl: record.sourceUrl,
        },
      })
      .returning();

    if (!row) return { ok: false as const, error: "Could not save the compound." };

    await recordAudit({
      actorId: session.user.id,
      projectId: project.id,
      action: "compound.added",
      objectType: "compound",
      objectId: row.id,
      metadata: { cid: record.cid, inchikey: record.inchikey },
    });
    revalidatePath(`/projects/${project.id}/compounds`);
    revalidatePath(`/projects/${project.id}/docking`);
    return { ok: true as const, compoundId: row.id };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not add compound." };
  }
}

export async function updateCompoundRoleAction(
  projectId: string,
  compoundId: string,
  role: "exploratory" | "reference" | "control"
) {
  const { project } = await requireProject(projectId);
  const isControl = role !== "exploratory";
  await db
    .update(compounds)
    .set({
      isControl,
      controlType:
        role === "control" ? "co-crystal redocking control" : role === "reference" ? "reference inhibitor" : null,
    })
    .where(and(eq(compounds.id, compoundId), eq(compounds.projectId, project.id)));
  revalidatePath(`/projects/${project.id}/compounds`);
  revalidatePath(`/projects/${project.id}/docking`);
  return { ok: true as const };
}

export async function deleteCompoundAction(projectId: string, compoundId: string) {
  const { project } = await requireProject(projectId);
  await db
    .delete(compounds)
    .where(and(eq(compounds.id, compoundId), eq(compounds.projectId, project.id)));
  revalidatePath(`/projects/${project.id}/compounds`);
  revalidatePath(`/projects/${project.id}/docking`);
  return { ok: true as const };
}
