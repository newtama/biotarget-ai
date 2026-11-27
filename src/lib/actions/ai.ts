"use server";

import { explainProject } from "@/lib/ai/explain";
import { recordAudit } from "@/lib/audit";
import { requireProject } from "@/lib/authz";

export async function explainProjectAction(projectId: string) {
  const { project, session } = await requireProject(projectId);
  try {
    const explanation = await explainProject(project);
    await recordAudit({
      actorId: session.user.id,
      projectId: project.id,
      action: "ai.explained",
      objectType: "analysis_run",
      metadata: {
        available: explanation.available,
        model: explanation.model,
        promptVersion: explanation.promptVersion,
        droppedClaims: explanation.droppedClaims,
      },
    });
    return { ok: true as const, explanation };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "The explainer could not complete.",
    };
  }
}
