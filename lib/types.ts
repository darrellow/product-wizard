/** Shared domain types mirroring the database schema (supabase/migrations). */

export type IdeaStatus = "new" | "approved" | "rejected" | "archived";
export type ProductStatus =
  | "pending"
  | "building"
  | "running"
  | "failed"
  | "stopped";
export type JobType = "idea_gen" | "product_build";
export type JobStatus = "queued" | "running" | "succeeded" | "failed";

export interface Idea {
  id: string;
  created_at: string;
  name: string;
  slug: string;
  problem: string;
  mvp_features: string[];
  monetization: string;
  sources: IdeaSource[];
  status: IdeaStatus;
  gen_job_id: string | null;
}

export interface IdeaSource {
  title: string;
  url?: string;
  note?: string;
}

export interface Product {
  id: string;
  idea_id: string;
  name: string;
  slug: string;
  status: ProductStatus;
  repo_path: string | null;
  app_port: number | null;
  supabase_port_base: number | null;
  subdomain: string | null;
  build_job_id: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface Job {
  id: string;
  type: JobType;
  product_id: string | null;
  status: JobStatus;
  log: string;
  exit_code: number | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface PortAllocation {
  port: number;
  kind: string;
  product_id: string | null;
}

export interface Settings {
  id: number;
  idea_gen_cron: string;
  ideas_per_run: number;
  stripe_test_secret: string | null;
  stripe_test_publishable: string | null;
  build_concurrency: number;
  max_products: number;
}

/** The structured shape Claude must emit during idea generation. */
export interface GeneratedIdea {
  name: string;
  problem: string;
  mvp_features: string[];
  monetization: string;
  sources: IdeaSource[];
}
