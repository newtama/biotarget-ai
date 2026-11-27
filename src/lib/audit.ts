import { db } from "@/lib/db";
import { auditEvents } from "@/lib/schema";

export async function recordAudit(input: {
  actorId?: string | null;
  projectId?: string | null;
  action: string;
  objectType?: string;
  objectId?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditEvents).values({
      actorId: input.actorId ?? null,
      projectId: input.projectId ?? null,
      action: input.action,
      objectType: input.objectType,
      objectId: input.objectId,
      metadataJson: input.metadata,
    });
  } catch (error) {
    // Audit must never break the user's action, but it should be visible in logs.
    console.error("Failed to record audit event", input.action, error);
  }
}
