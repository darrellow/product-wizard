import { createAdminClient } from "@/lib/supabase/admin";
import { slugify, uniqueSlug } from "@/lib/util";
import type { GeneratedIdea, Idea } from "@/lib/types";

/** Recent idea names, used to steer generation away from duplicates. */
export async function getRecentIdeaNames(limit = 40): Promise<string[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("ideas")
    .select("name")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => r.name as string);
}

/** Insert freshly generated ideas with unique slugs. Returns inserted rows. */
export async function insertGeneratedIdeas(
  ideas: GeneratedIdea[],
  genJobId: string,
): Promise<Idea[]> {
  const supabase = createAdminClient();

  const { data: existing } = await supabase.from("ideas").select("slug");
  const taken = new Set((existing ?? []).map((r) => r.slug as string));

  const rows = ideas.map((idea) => {
    const slug = uniqueSlug(slugify(idea.name), taken);
    taken.add(slug);
    return {
      name: idea.name,
      slug,
      problem: idea.problem,
      mvp_features: idea.mvp_features,
      monetization: idea.monetization,
      sources: idea.sources ?? [],
      status: "new" as const,
      gen_job_id: genJobId,
    };
  });

  const { data, error } = await supabase.from("ideas").insert(rows).select("*");
  if (error) throw error;
  return (data ?? []) as Idea[];
}
