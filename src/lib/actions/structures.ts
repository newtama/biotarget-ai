"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { saveArtifact } from "@/lib/artifacts";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";
import { db } from "@/lib/db";
import { getStructureDetail, searchStructures } from "@/lib/providers/rcsb";
import { proteinStructures, dataAssets } from "@/lib/schema";

export async function searchStructuresAction(projectId: string, query: string) {
  await requireProject(projectId);
  const trimmed = query.trim();
  if (trimmed.length < 2) return { ok: false as const, error: "Enter at least two characters." };
  try {
    const result = await searchStructures(trimmed, { rows: 12 });
    return { ok: true as const, hits: result.data, provenance: result.provenance };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "RCSB search failed.",
    };
  }
}

export async function selectStructureAction(
  projectId: string,
  pdbId: string,
  chainId?: string
) {
  const { project, session } = await requireProject(projectId);
  const id = pdbId.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(id)) return { ok: false as const, error: "Invalid PDB ID." };

  try {
    const detail = await getStructureDetail(id);
    const selectedChain =
      chainId ??
      detail.data.entities.find((entity) => entity.chainIds.length > 0)?.chainIds[0] ??
      "A";

    const response = await fetch(`https://files.rcsb.org/download/${id}.pdb`, {
      headers: { "User-Agent": "BioTargetAI/1.0 (structure retrieval)" },
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) throw new Error(`RCSB file download returned ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const artifact = await saveArtifact(project.id, `${id}.pdb`, buffer);

    await db.insert(dataAssets).values({
      projectId: project.id,
      assetType: "structure",
      filename: `${id}.pdb`,
      storageKey: artifact.key,
      sha256: artifact.sha256,
      sizeBytes: artifact.bytes,
      mimeType: "chemical/x-pdb",
      sourceUri: detail.data.sourceUrl,
      sourceVersion: "RCSB",
      retrievalDate: new Date(detail.provenance.retrievedAt),
      schemaJson: { pdbId: id, chain: selectedChain },
    });

    const [structure] = await db
      .insert(proteinStructures)
      .values({
        projectId: project.id,
        pdbId: id,
        title: detail.data.title,
        method: detail.data.method,
        resolution: detail.data.resolution,
        organism: detail.data.organism,
        entityId: detail.data.entities.find((entity) => entity.chainIds.includes(selectedChain))?.entityId,
        chainId: selectedChain,
        ligandCodesJson: detail.data.ligands.map((ligand) => ligand.code),
        source: "rcsb",
        sourceUrl: detail.data.sourceUrl,
        retrievalDate: new Date(detail.provenance.retrievedAt),
        storageKey: artifact.key,
        sha256: artifact.sha256,
        prepJson: {
          selectedChain,
          entities: detail.data.entities,
          ligands: detail.data.ligands,
          removedHeteroAtoms: true,
        },
        warningsJson: [
          "Receptor preparation removes waters, heteroatoms and all chains except the selected one.",
          "Inspect missing residues and bound ligands before interpreting any docking result.",
        ],
      })
      .returning();

    if (!structure) return { ok: false as const, error: "Could not save the structure." };

    await recordAudit({
      actorId: session.user.id,
      projectId: project.id,
      action: "structure.selected",
      objectType: "protein_structure",
      objectId: structure.id,
      metadata: { pdbId: id, chain: selectedChain },
    });

    revalidatePath(`/projects/${project.id}/structures`);
    revalidatePath(`/projects/${project.id}/docking`);
    return { ok: true as const, structureId: structure.id };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Could not retrieve the structure.",
    };
  }
}

export async function updateStructureChainAction(
  projectId: string,
  structureId: string,
  chainId: string
) {
  const { project } = await requireProject(projectId);
  const [structure] = await db
    .select()
    .from(proteinStructures)
    .where(and(eq(proteinStructures.id, structureId), eq(proteinStructures.projectId, project.id)))
    .limit(1);
  if (!structure) return { ok: false as const, error: "Structure not found." };

  await db
    .update(proteinStructures)
    .set({
      chainId,
      prepJson: { ...(structure.prepJson ?? {}), selectedChain: chainId },
    })
    .where(eq(proteinStructures.id, structureId));

  revalidatePath(`/projects/${project.id}/structures`);
  revalidatePath(`/projects/${project.id}/docking`);
  return { ok: true as const };
}

export async function deleteStructureAction(projectId: string, structureId: string) {
  const { project } = await requireProject(projectId);
  await db
    .delete(proteinStructures)
    .where(and(eq(proteinStructures.id, structureId), eq(proteinStructures.projectId, project.id)));
  revalidatePath(`/projects/${project.id}/structures`);
  revalidatePath(`/projects/${project.id}/docking`);
  return { ok: true as const };
}
