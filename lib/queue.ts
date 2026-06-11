import { createAdminClient } from "@/lib/supabase/admin";
import type { Job, JobStatus, JobType } from "@/lib/types";

/** Enqueue a new job. Returns the created job id. */
export async function createJob(
  type: JobType,
  productId?: string,
): Promise<string> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("jobs")
    .insert({ type, product_id: productId ?? null, status: "queued" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/**
 * Atomically claim the oldest queued job of the given types and mark it
 * running. Returns null when the queue is empty.
 */
export async function claimNextJob(types: JobType[]): Promise<Job | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("claim_next_job", {
    p_types: types,
  });
  if (error) throw error;
  return (data as Job | null) ?? null;
}

/** Patch arbitrary fields on a job. */
export async function updateJob(
  id: string,
  fields: Partial<Pick<Job, "log" | "status" | "exit_code" | "finished_at">>,
): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("jobs").update(fields).eq("id", id);
  if (error) throw error;
}

/** Mark a job finished (succeeded/failed) with its exit code. */
export async function finishJob(
  id: string,
  status: Extract<JobStatus, "succeeded" | "failed">,
  exitCode: number,
  finalLog: string,
): Promise<void> {
  await updateJob(id, {
    status,
    exit_code: exitCode,
    finished_at: new Date().toISOString(),
    log: finalLog,
  });
}

/**
 * Accumulates log text locally and flushes the full string to the job row on a
 * debounce. The worker is the only writer per job, so last-write-wins is safe.
 */
export class JobLog {
  private buffer = "";
  private dirty = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly jobId: string,
    private readonly flushMs = 1500,
  ) {}

  append(line: string) {
    this.buffer += (this.buffer ? "\n" : "") + line;
    this.dirty = true;
    if (!this.timer) {
      this.timer = setTimeout(() => void this.flush(), this.flushMs);
    }
  }

  get text() {
    return this.buffer;
  }

  async flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.dirty) return;
    this.dirty = false;
    try {
      await updateJob(this.jobId, { log: this.buffer });
    } catch {
      // Transient DB error — the next flush will carry the full buffer anyway.
      this.dirty = true;
    }
  }
}
