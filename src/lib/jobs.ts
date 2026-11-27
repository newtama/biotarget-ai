import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import type { JobStatus, RunType } from "@/lib/domain/types";
import { idempotencyKey as makeKey } from "@/lib/ids";
import { jobEvents, jobs } from "@/lib/schema";

export async function enqueueJob(input: {
  projectId: string | null;
  type: RunType;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  maxAttempts?: number;
  scheduledAt?: Date;
}) {
  const key = input.idempotencyKey ?? makeKey({ type: input.type, ...input.payload });

  const existing = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.idempotencyKey, key), inArray(jobs.status, ["queued", "running", "succeeded"])))
    .limit(1);

  if (existing[0]) return { job: existing[0], reused: true };

  const [job] = await db
    .insert(jobs)
    .values({
      projectId: input.projectId,
      type: input.type,
      idempotencyKey: key,
      payloadJson: input.payload,
      maxAttempts: input.maxAttempts ?? 2,
      scheduledAt: input.scheduledAt ?? new Date(),
    })
    .onConflictDoNothing({ target: jobs.idempotencyKey })
    .returning();

  if (!job) {
    const [fallback] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.idempotencyKey, key))
      .limit(1);
    return { job: fallback, reused: true };
  }

  await db.insert(jobEvents).values({
    jobId: job.id,
    fromStatus: null,
    toStatus: "queued",
    message: "Job accepted",
  });

  return { job, reused: false };
}

export async function getJob(jobId: string) {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) return null;
  const events = await db
    .select()
    .from(jobEvents)
    .where(eq(jobEvents.jobId, jobId))
    .orderBy(jobEvents.createdAt);
  return { job, events };
}

export async function cancelJob(jobId: string, projectId: string) {
  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.projectId, projectId)))
    .limit(1);
  if (!job) return null;
  if (job.status !== "queued" && job.status !== "running") return job;

  const [updated] = await db
    .update(jobs)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(eq(jobs.id, jobId))
    .returning();

  await db.insert(jobEvents).values({
    jobId,
    fromStatus: job.status,
    toStatus: "cancelled",
    message: "Cancelled by user",
  });

  return updated;
}

export async function listProjectJobs(projectId: string, limit = 20) {
  return db
    .select()
    .from(jobs)
    .where(eq(jobs.projectId, projectId))
    .orderBy(jobs.createdAt)
    .limit(limit);
}

export type JobRecord = typeof jobs.$inferSelect;
export type JobEventRecord = typeof jobEvents.$inferSelect;
export type JobStatusType = JobStatus;
