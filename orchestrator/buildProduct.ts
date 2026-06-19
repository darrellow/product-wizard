import { promises as fs } from "node:fs";
import path from "node:path";
import { config, supabasePorts } from "@/lib/config";
import { runClaude, formatEvent } from "@/lib/claude";
import { exec } from "@/lib/exec";
import { JobLog, finishJob } from "@/lib/queue";
import { allocatePorts } from "@/lib/ports";
import { scaffoldProduct } from "@/lib/scaffold";
import { registerSubdomain } from "@/lib/nginx";
import { startProduct, pm2Available } from "@/lib/pm2";
import { getProduct, updateProduct } from "@/lib/products";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Idea, Job, Product } from "@/lib/types";

const BUILD_TIMEOUT = 45 * 60 * 1000;

export async function runProductBuildJob(job: Job): Promise<void> {
  const log = new JobLog(job.id);
  const event = (e: Parameters<typeof formatEvent>[0]) => {
    const line = formatEvent(e);
    if (line) log.append(line);
  };

  if (!job.product_id) {
    await finishJob(job.id, "failed", 1, "build job has no product_id");
    return;
  }

  const product = await getProduct(job.product_id);
  if (!product) {
    await finishJob(job.id, "failed", 1, "product not found");
    return;
  }

  try {
    await updateProduct(product.id, { status: "building", build_job_id: job.id });
    const idea = await getIdea(product.idea_id);

    // 1. Allocate ports (or reuse existing on rebuild).
    let ports;
    if (product.app_port && product.supabase_port_base) {
      log.append(`[build] ${product.name} (${product.slug}) — reusing ports`);
      ports = {
        appPort: product.app_port,
        supabaseBase: product.supabase_port_base,
        supabase: supabasePorts(product.supabase_port_base),
      };
    } else {
      log.append(`[build] ${product.name} (${product.slug}) — allocating ports`);
      ports = await allocatePorts(product.id);
    }

    // Create an EMPTY repo dir so `create-next-app .` works inside it.
    const repoPath = path.join(config.productsRoot, product.slug);
    await fs.mkdir(repoPath, { recursive: true });
    await updateProduct(product.id, {
      repo_path: repoPath,
      app_port: ports.appPort,
      supabase_port_base: ports.supabaseBase,
      subdomain: `${product.slug}.${config.baseDomain}`,
    });
    log.append(
      `[build] repo=${repoPath} app_port=${ports.appPort} supabase_base=${ports.supabaseBase}`,
    );

    // 2. Build the app with Claude Code (Opus 4.8) in the empty dir.
    const buildPrompt = await renderBuildPrompt(product, idea, ports.appPort, ports.supabase.api);
    log.append(`[build] running Claude Code to build the app…`);
    const built = await runClaude({
      prompt: buildPrompt,
      cwd: repoPath,
      timeoutMs: BUILD_TIMEOUT,
      onEvent: event,
    });
    if (!built.ok) {
      throw new Error(`Claude build run failed (exit ${built.exitCode})`);
    }

    // 3. Write the lean Supabase config + .env.local (orchestrator owns ports),
    //    then verify the build with one automated fix pass on failure.
    await scaffoldProduct({
      slug: product.slug,
      appPort: ports.appPort,
      supabaseBase: ports.supabaseBase,
    });
    let verify = await verifyBuild(repoPath, log);
    if (!verify.ok) {
      log.append(`[build] build failed — asking Claude to fix once`);
      const fix = await runClaude({
        prompt: fixPrompt(verify.output),
        cwd: repoPath,
        timeoutMs: BUILD_TIMEOUT,
        onEvent: event,
      });
      if (fix.ok) verify = await verifyBuild(repoPath, log);
    }
    if (!verify.ok) {
      throw new Error("npm run build failed after fix attempt");
    }
    log.append(`[build] ✓ build succeeded`);

    // 4. Bring up the product's Supabase stack + apply migrations.
    await bringUpSupabase(repoPath, log);

    // 5. Run the product under PM2 on its assigned port.
    if (!(await pm2Available())) {
      throw new Error("pm2 is not installed (run scripts/setup.sh)");
    }
    const run = await startProduct(product.slug, repoPath, ports.appPort);
    if (!run.ok) throw new Error(`pm2 start failed: ${run.detail}`);
    log.append(`[build] ✓ product running under PM2 on port ${ports.appPort}`);

    // 6. Register the nginx subdomain (best-effort; product still runs locally).
    const nginx = await registerSubdomain(product.slug, ports.appPort);
    if (nginx.ok) log.append(`[build] ✓ serving at ${nginx.detail}`);
    else log.append(`[build] ⚠ nginx not configured: ${nginx.detail}`);

    await updateProduct(product.id, { status: "running", error: null });
    await log.flush();
    await finishJob(job.id, "succeeded", 0, log.text);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.append(`[build] ✗ ${message}`);
    await updateProduct(product.id, { status: "failed", error: message });
    await log.flush();
    await finishJob(job.id, "failed", 1, log.text);
  }
}

// --------------------------------------------------------------------------

async function getIdea(id: string): Promise<Idea> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("ideas")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data as Idea;
}

async function renderBuildPrompt(
  product: Product,
  idea: Idea,
  appPort: number,
  apiPort: number,
): Promise<string> {
  const tmpl = await fs.readFile(
    path.join(config.repoRoot, "templates", "product-build-prompt.md"),
    "utf8",
  );
  const features = (idea.mvp_features ?? [])
    .map((f) => `  - ${f}`)
    .join("\n");
  return tmpl
    .replaceAll("{{PRODUCT_NAME}}", product.name)
    .replaceAll("{{SLUG}}", product.slug)
    .replaceAll("{{PROBLEM}}", idea.problem)
    .replaceAll("{{MVP_FEATURES}}", features)
    .replaceAll("{{MONETIZATION}}", idea.monetization)
    .replaceAll("{{APP_PORT}}", String(appPort))
    .replaceAll("{{SUPABASE_API_URL}}", `http://127.0.0.1:${apiPort}`);
}

function fixPrompt(buildOutput: string): string {
  return [
    "The Next.js production build is currently failing. Here is the output of",
    "`npm install && npm run build`:",
    "",
    "```",
    buildOutput.slice(-6000),
    "```",
    "",
    "Fix all errors so that `npm run build` succeeds. Do not change the Supabase",
    "ports in supabase/config.toml or the values in .env.local. When done, the",
    "production build must pass cleanly.",
  ].join("\n");
}

async function verifyBuild(
  repoPath: string,
  log: JobLog,
): Promise<{ ok: boolean; output: string }> {
  log.append(`[verify] npm install`);
  const install = await exec("npm", ["install"], {
    cwd: repoPath,
    timeoutMs: 15 * 60 * 1000,
    onLine: (l) => log.append(`[npm] ${l}`),
  });
  log.append(`[verify] npm run build`);
  const build = await exec("npm", ["run", "build"], {
    cwd: repoPath,
    timeoutMs: 20 * 60 * 1000,
    onLine: (l) => log.append(`[build] ${l}`),
  });
  const output = `${install.stdout}\n${install.stderr}\n${build.stdout}\n${build.stderr}`;
  return { ok: install.code === 0 && build.code === 0, output };
}

async function bringUpSupabase(repoPath: string, log: JobLog): Promise<void> {
  log.append(`[supabase] starting local stack`);
  const start = await exec("supabase", ["start"], {
    cwd: repoPath,
    timeoutMs: 10 * 60 * 1000,
    onLine: (l) => log.append(`[supabase] ${l}`),
  });
  if (start.code !== 0) {
    throw new Error(`supabase start failed: ${start.stderr || start.stdout}`);
  }
  log.append(`[supabase] applying migrations (db reset)`);
  const reset = await exec("supabase", ["db", "reset"], {
    cwd: repoPath,
    timeoutMs: 5 * 60 * 1000,
    onLine: (l) => log.append(`[supabase] ${l}`),
  });
  if (reset.code !== 0) {
    log.append(`[supabase] ⚠ db reset failed: ${reset.stderr || reset.stdout}`);
  }
}
