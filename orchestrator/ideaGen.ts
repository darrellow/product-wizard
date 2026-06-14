import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "@/lib/config";
import { runClaude, formatEvent } from "@/lib/claude";
import { JobLog, finishJob } from "@/lib/queue";
import { getRecentIdeaNames, insertGeneratedIdeas } from "@/lib/ideas";
import { getSettings } from "@/lib/settings";
import { ideaBatchSchema, extractJsonObject } from "@/lib/schema";
import type { Job } from "@/lib/types";

/**
 * Run an idea-generation job: research with Claude (WebSearch/WebFetch), parse
 * the structured ideas, validate, and persist them.
 */
export async function runIdeaGenJob(job: Job): Promise<void> {
  const log = new JobLog(job.id);
  log.append(`[idea-gen] job ${job.id} started`);

  try {
    const settings = await getSettings();
    const count = settings.ideas_per_run;
    const existing = await getRecentIdeaNames();

    const tmpl = await fs.readFile(
      path.join(config.repoRoot, "templates", "idea-gen-prompt.md"),
      "utf8",
    );
    const prompt = tmpl
      .replaceAll("{{COUNT}}", String(count))
      .replaceAll(
        "{{EXISTING_NAMES}}",
        existing.length ? existing.join(", ") : "(none yet)",
      );

    log.append(`[idea-gen] researching and generating ${count} ideas…`);

    const result = await runClaude({
      prompt,
      tools: ["WebSearch", "WebFetch"],
      timeoutMs: 15 * 60 * 1000,
      onEvent: (evt) => {
        const line = formatEvent(evt);
        if (line) log.append(line);
      },
    });

    if (!result.ok) {
      log.append(`[idea-gen] Claude exited with code ${result.exitCode}`);
      await log.flush();
      await finishJob(job.id, "failed", result.exitCode || 1, log.text);
      return;
    }

    const parsed = ideaBatchSchema.parse(extractJsonObject(result.resultText));
    const inserted = await insertGeneratedIdeas(parsed.ideas, job.id);

    log.append(
      `[idea-gen] inserted ${inserted.length} ideas: ${inserted
        .map((i) => i.name)
        .join(", ")}`,
    );
    await log.flush();
    await finishJob(job.id, "succeeded", 0, log.text);
  } catch (err) {
    log.append(`[idea-gen] error: ${err instanceof Error ? err.message : String(err)}`);
    await log.flush();
    await finishJob(job.id, "failed", 1, log.text);
  }
}
