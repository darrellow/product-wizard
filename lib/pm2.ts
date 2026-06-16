import { exec } from "@/lib/exec";

/**
 * Manage a product's long-running process under PM2. Each product runs as a
 * PM2 app named `prod-<slug>` so it survives reboots (with `pm2 save`).
 */
export function pm2Name(slug: string): string {
  return `prod-${slug}`;
}

/**
 * Start (or restart) a product in production mode on its assigned port.
 * Assumes the product has already been built (`npm run build`).
 */
export async function startProduct(
  slug: string,
  repoPath: string,
  appPort: number,
): Promise<{ ok: boolean; detail: string }> {
  const name = pm2Name(slug);
  // Delete any stale process with the same name, then start fresh.
  await exec("pm2", ["delete", name]);

  const res = await exec(
    "pm2",
    [
      "start",
      "npm",
      "--name",
      name,
      "--cwd",
      repoPath,
      "--",
      "run",
      "start",
      "--",
      "-p",
      String(appPort),
    ],
    { env: { ...process.env, PORT: String(appPort) } },
  );
  if (res.code !== 0) {
    return { ok: false, detail: res.stderr || res.stdout };
  }
  await exec("pm2", ["save"]);
  return { ok: true, detail: name };
}

export async function stopProduct(slug: string): Promise<void> {
  await exec("pm2", ["stop", pm2Name(slug)]);
  await exec("pm2", ["save"]);
}

export async function deleteProduct(slug: string): Promise<void> {
  await exec("pm2", ["delete", pm2Name(slug)]);
  await exec("pm2", ["save"]);
}

/** Best-effort check that PM2 is installed. */
export async function pm2Available(): Promise<boolean> {
  const res = await exec("pm2", ["--version"]);
  return res.code === 0;
}
