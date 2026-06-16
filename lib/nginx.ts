import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "@/lib/config";
import { exec } from "@/lib/exec";

/**
 * Render a per-product nginx reverse-proxy config from the template and write
 * it into the routes include dir, then validate + reload nginx.
 *
 * The routes dir is owned by this user (set up once by scripts/setup.sh), so no
 * sudo is needed to write the file. `nginx -t`/`-s reload` run via a narrow
 * passwordless sudoers rule (also installed by setup.sh).
 */
export async function registerSubdomain(
  slug: string,
  appPort: number,
): Promise<{ ok: boolean; detail: string }> {
  const subdomain = `${slug}.${config.baseDomain}`;
  const tmplPath = path.join(
    config.repoRoot,
    "templates",
    "nginx-product.conf.tmpl",
  );
  const template = await fs.readFile(tmplPath, "utf8");
  const rendered = template
    .replaceAll("{{SUBDOMAIN}}", subdomain)
    .replaceAll("{{APP_PORT}}", String(appPort))
    .replaceAll("{{SLUG}}", slug)
    .replaceAll("{{BASE_DOMAIN}}", config.baseDomain);

  const confPath = path.join(config.nginxRoutesDir, `${slug}.conf`);

  // Capture the current on-disk config (if any) so we can roll back. nginx -t
  // validates *every* route file together, so a single bad file left in place
  // would wedge all future reloads — including other products and the certbot
  // renewal hook — until someone removes it by hand.
  let previous: string | null = null;
  try {
    previous = await fs.readFile(confPath, "utf8");
  } catch {
    previous = null; // no existing route for this slug
  }

  const rollback = async () => {
    if (previous === null) {
      await fs.rm(confPath, { force: true });
    } else {
      await fs.writeFile(confPath, previous, "utf8");
    }
  };

  try {
    await fs.writeFile(confPath, rendered, "utf8");
  } catch (err) {
    return {
      ok: false,
      detail: `Could not write ${confPath} (is ${config.nginxRoutesDir} created and owned by this user?): ${String(err)}`,
    };
  }

  const test = await exec("sudo", ["nginx", "-t"]);
  if (test.code !== 0) {
    await rollback();
    return { ok: false, detail: `nginx -t failed: ${test.stderr || test.stdout}` };
  }
  const reload = await exec("sudo", ["nginx", "-s", "reload"]);
  if (reload.code !== 0) {
    await rollback();
    return {
      ok: false,
      detail: `nginx reload failed: ${reload.stderr || reload.stdout}`,
    };
  }
  return { ok: true, detail: `https://${subdomain}` };
}

/** Remove a product's nginx route and reload. */
export async function unregisterSubdomain(slug: string): Promise<void> {
  const confPath = path.join(config.nginxRoutesDir, `${slug}.conf`);
  await fs.rm(confPath, { force: true });
  await exec("sudo", ["nginx", "-s", "reload"]);
}
