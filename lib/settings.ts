import { createAdminClient } from "@/lib/supabase/admin";
import type { Settings } from "@/lib/types";

const DEFAULTS: Settings = {
  id: 1,
  idea_gen_cron: "0 8 * * *",
  ideas_per_run: 5,
  stripe_test_secret: null,
  stripe_test_publishable: null,
  build_concurrency: 1,
  max_products: 20,
};

export async function getSettings(): Promise<Settings> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return { ...DEFAULTS, ...(data ?? {}) } as Settings;
}

export async function updateSettings(
  fields: Partial<Omit<Settings, "id">>,
): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("settings")
    .update(fields)
    .eq("id", 1);
  if (error) throw error;
}
