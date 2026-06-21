/**
 * Product Wizard orchestrator — a single long-running worker (run under PM2).
 *
 *  • Processes the job queue SERIALLY (idea_gen + product_build), so heavy
 *    Claude Code builds run one at a time and respect subscription rate limits.
 *  • Fires idea generation on a cron schedule read from the settings table,
 *    re-syncing whenever the schedule changes.
 */
import path from "node:path";
import cron from "node-cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimNextJob, createJob } from "@/lib/queue";
import { getSettings } from "@/lib/settings";
import { runIdeaGenJob } from "@/orchestrator/ideaGen";
import { runProductBuildJob } from "@/orchestrator/buildProduct";

// Load .env.local (Next does this for the app; the worker must do it itself).
try {
  process.loadEnvFile(path.join(process.cwd(), ".env.local"));
} catch {
  // No .env.local — rely on process env / code defaults.
}

const IDLE_POLL_MS = 4000;
let running = true;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Enqueue an idea-gen job only if one isn't already queued or running. */
async function enqueueIdeaGenIfIdle(reason: string): Promise<void> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("jobs")
    .select("id")
    .eq("type", "idea_gen")
    .in("status", ["queued", "running"])
    .limit(1);
  if (data && data.length > 0) {
    console.log(`[cron] idea-gen already pending — skipping (${reason})`);
    return;
  }
  const id = await createJob("idea_gen");
  console.log(`[cron] enqueued idea-gen job ${id} (${reason})`);
}

// --- cron sync ------------------------------------------------------------
let currentCron = "";
let task: ReturnType<typeof cron.schedule> | null = null;

async function syncCron(): Promise<void> {
  let expr = currentCron;
  try {
    expr = (await getSettings()).idea_gen_cron;
  } catch (err) {
    console.error("[cron] could not read settings:", err);
    return;
  }
  if (expr === currentCron) return;
  if (!cron.validate(expr)) {
    console.error(`[cron] invalid cron expression: ${expr}`);
    return;
  }
  task?.stop();
  task = cron.schedule(expr, () => void enqueueIdeaGenIfIdle("scheduled"));
  currentCron = expr;
  console.log(`[cron] idea generation scheduled: ${expr}`);
}

// --- serial work loop -----------------------------------------------------
async function workLoop(): Promise<void> {
  console.log("[worker] queue loop started");
  while (running) {
    let job;
    try {
      job = await claimNextJob(["idea_gen", "product_build"]);
    } catch (err) {
      console.error("[worker] claim error:", err);
      await sleep(IDLE_POLL_MS);
      continue;
    }
    if (!job) {
      await sleep(IDLE_POLL_MS);
      continue;
    }
    console.log(`[worker] processing ${job.type} job ${job.id}`);
    try {
      if (job.type === "idea_gen") await runIdeaGenJob(job);
      else await runProductBuildJob(job);
    } catch (err) {
      console.error(`[worker] job ${job.id} crashed:`, err);
    }
  }
}

async function main(): Promise<void> {
  await syncCron();
  setInterval(() => void syncCron(), 60_000);
  await workLoop();
}

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    console.log(`\n[worker] ${sig} — shutting down`);
    running = false;
    task?.stop();
    setTimeout(() => process.exit(0), 500);
  });
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
