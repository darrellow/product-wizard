/**
 * Central configuration for the Product Wizard dashboard + orchestrator.
 * Values are read from the environment with sensible local-dev defaults so the
 * app works out of the box against a local Supabase stack.
 */
import path from "node:path";

/** Absolute path to the dashboard repo (also used to locate templates). */
const REPO_ROOT = process.env.REPO_ROOT ?? path.resolve(process.cwd());

export const config = {
  /** Base domain; products are served at <slug>.<baseDomain>, dashboard at dashboard.<baseDomain>. */
  get baseDomain() {
    return process.env.BASE_DOMAIN ?? "domain.com";
  },

  /** Port the dashboard itself listens on (behind nginx). */
  dashboardPort: Number(process.env.DASHBOARD_PORT ?? 3000),

  /** Directory where each product codebase is created (<repo>/.products/<slug>). */
  productsRoot:
    process.env.PRODUCTS_ROOT ?? path.join(REPO_ROOT, ".products"),

  /** nginx route-config include dir (owned by this user; see setup.sh). */
  nginxRoutesDir: process.env.NGINX_ROUTES_DIR ?? "/etc/product-wizard/routes",

  /** The headless Claude Code binary + model used for generation and builds. */
  claudeBin: process.env.CLAUDE_BIN ?? "claude",
  claudeModel: process.env.CLAUDE_MODEL ?? "claude-opus-4-8",

  /** Absolute path to the dashboard repo (used to locate templates). */
  repoRoot: REPO_ROOT,

  /**
   * Port allocation scheme.
   * - App ports start at 3001 (3000 reserved for the dashboard).
   * - Each product gets a 100-wide Supabase port block starting at 54400.
   */
  ports: {
    appBase: 3001,
    supabaseBlockStart: 54400,
    supabaseBlockSize: 100,
    /** Fixed offsets within a product's Supabase block (added to the block base). */
    supabaseOffsets: {
      api: 1,
      db: 2,
      studio: 3,
      inbucket: 4,
      analytics: 7,
      pooler: 9,
      shadow: 12,
    } as const,
  },

  /** Stripe runs in sandbox/test mode for all dev products. */
  stripeMode: "test" as const,
} as const;

/** Compute the concrete Supabase ports for a given block base. */
export function supabasePorts(base: number) {
  const o = config.ports.supabaseOffsets;
  return {
    base,
    api: base + o.api,
    db: base + o.db,
    studio: base + o.studio,
    inbucket: base + o.inbucket,
    analytics: base + o.analytics,
    pooler: base + o.pooler,
    shadow: base + o.shadow,
  };
}

export type SupabasePorts = ReturnType<typeof supabasePorts>;
