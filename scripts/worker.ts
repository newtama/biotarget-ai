/**
 * BioTarget AI durable worker.
 *
 * Claims one job at a time from Postgres with FOR UPDATE SKIP LOCKED, runs it in
 * an isolated workspace, and records every state transition. Run alongside the
 * web app:
 *
 *   pnpm worker        # or pnpm dev:all
 */
import { hostname } from "os";

try {
  const load = (process as NodeJS.Process & { loadEnvFile?: (path?: string) => void }).loadEnvFile;
  load?.();
} catch {
  // Environment may be provided by the shell.
}

const workerId = `${hostname()}-${process.pid}`;
let running = true;

function log(message: string, detail?: unknown) {
  const suffix = detail === undefined ? "" : ` ${JSON.stringify(detail)}`;
  console.log(`[${new Date().toISOString()}] [worker ${workerId}] ${message}${suffix}`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const { claimNextJob, failJob, markJobEvent, reapStaleJobs } = await import("@/lib/jobs-queue");
  const { runDockingJob } = await import("@/lib/worker/docking");

  process.on("SIGINT", () => {
    running = false;
    log("Shutdown requested; finishing the current job");
  });
  process.on("SIGTERM", () => {
    running = false;
  });

  log("Worker started");
  await reapStaleJobs().catch((error) => log("Could not reap stale jobs", String(error)));
  let lastReap = Date.now();

  while (running) {
    if (Date.now() - lastReap > 60_000) {
      const requeued = await reapStaleJobs().catch(() => 0);
      if (requeued > 0) log("Requeued stale jobs", { count: requeued });
      lastReap = Date.now();
    }
    let job;
    try {
      job = await claimNextJob(workerId);
    } catch (error) {
      log("Database unavailable; retrying", error instanceof Error ? error.message : String(error));
      await sleep(5000);
      continue;
    }

    if (!job) {
      await sleep(1500);
      continue;
    }

    log("Claimed job", { id: job.id, type: job.type, attempts: job.attempts });
    try {
      await markJobEvent(job.id, "queued", "running", `Worker ${workerId} claimed the job`);
      if (job.type === "docking") {
        await runDockingJob(job, workerId);
        log("Docking job finished", { id: job.id });
      } else {
        await failJob(job.id, `Unsupported job type: ${job.type}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const detail = error instanceof Error ? error.stack : undefined;
      const retry = job.attempts < job.maxAttempts;
      log("Job failed", { id: job.id, retry, message });
      await failJob(job.id, message, detail, retry).catch((failure) =>
        log("Could not record job failure", String(failure))
      );
    }
  }

  log("Worker stopped");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
