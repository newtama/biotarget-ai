import { sql } from "@/lib/db";

export interface ClaimedJob {
  id: string;
  projectId: string | null;
  type: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  payload: Record<string, unknown>;
}

/**
 * Atomically claim one queued job. Postgres's SKIP LOCKED makes the queue safe
 * for multiple workers without Redis, and keeps every transition in the same
 * database as the run it belongs to.
 */
export async function claimNextJob(workerId: string): Promise<ClaimedJob | null> {
  const rows = await sql<{
    id: string;
    project_id: string | null;
    type: string;
    status: string;
    attempts: number;
    max_attempts: number;
    payload_json: Record<string, unknown>;
  }[]>`
    UPDATE jobs
    SET status = 'running',
        attempts = attempts + 1,
        started_at = now(),
        heartbeat_at = now(),
        worker_id = ${workerId}
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'queued' AND scheduled_at <= now()
      ORDER BY scheduled_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, project_id, type, status, attempts, max_attempts, payload_json
  `;

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    type: row.type,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    payload: row.payload_json,
  };
}

export async function markJobEvent(
  jobId: string,
  fromStatus: string | null,
  toStatus: string,
  message: string,
  metadata?: Record<string, unknown>
) {
  await sql`
    INSERT INTO job_events (job_id, from_status, to_status, message, metadata_json)
    VALUES (${jobId}, ${fromStatus}, ${toStatus}, ${message}, ${metadata ? JSON.stringify(metadata) : null})
  `;
}

export async function heartbeatJob(jobId: string, workerId: string) {
  await sql`
    UPDATE jobs SET heartbeat_at = now()
    WHERE id = ${jobId} AND worker_id = ${workerId} AND status = 'running'
  `;
}

export async function completeJob(jobId: string) {
  await sql`UPDATE jobs SET status = 'succeeded', finished_at = now() WHERE id = ${jobId} AND status = 'running'`;
  await markJobEvent(jobId, "running", "succeeded", "Job completed");
}

export async function failJob(jobId: string, message: string, detail?: string, retry = false) {
  if (retry) {
    await sql`
      UPDATE jobs
      SET status = 'queued', error_json = ${JSON.stringify({ message, detail })}, scheduled_at = now() + interval '5 seconds'
      WHERE id = ${jobId}
    `;
    await markJobEvent(jobId, "running", "queued", `Retry scheduled: ${message}`);
    return;
  }
  await sql`
    UPDATE jobs SET status = 'failed', finished_at = now(), error_json = ${JSON.stringify({ message, detail })}
    WHERE id = ${jobId}
  `;
  await markJobEvent(jobId, "running", "failed", message, { detail });
}

export async function cancelIfRequested(jobId: string): Promise<boolean> {
  const rows = await sql<{ status: string }[]>`SELECT status FROM jobs WHERE id = ${jobId}`;
  return rows[0]?.status === "cancelled";
}

/**
 * A worker can die mid-job. Heartbeats make the orphan visible; this reaper
 * returns it to the queue once, or fails it when attempts are exhausted.
 */
export async function reapStaleJobs(): Promise<number> {
  const requeued = await sql<{ id: string }[]>`
    UPDATE jobs
    SET status = 'queued',
        worker_id = null,
        heartbeat_at = null,
        scheduled_at = now()
    WHERE status = 'running'
      AND heartbeat_at < now() - interval '10 minutes'
      AND attempts < max_attempts
    RETURNING id
  `;
  await sql`
    UPDATE jobs
    SET status = 'failed', finished_at = now(),
        error_json = '{"message":"Worker heartbeat expired; attempts exhausted"}'::jsonb
    WHERE status = 'running'
      AND heartbeat_at < now() - interval '10 minutes'
      AND attempts >= max_attempts
  `;
  return requeued.length;
}
