import { createAdminClient } from "@/lib/supabase/admin";
import { slugify, uniqueSlug } from "@/lib/util";
import type { Idea, Product } from "@/lib/types";

export async function getProduct(id: string): Promise<Product | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as Product | null) ?? null;
}

export async function updateProduct(
  id: string,
  fields: Partial<Product>,
): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("products").update(fields).eq("id", id);
  if (error) throw error;
}

/**
 * Approve an idea: create a product row (with a unique slug) and mark the idea
 * approved. Returns the new product. Does NOT enqueue the build — the caller
 * does that so it can attach the job id.
 */
export async function createProductFromIdea(idea: Idea): Promise<Product> {
  const supabase = createAdminClient();

  const { data: existing } = await supabase.from("products").select("slug");
  const taken = new Set((existing ?? []).map((r) => r.slug as string));
  const slug = uniqueSlug(slugify(idea.name), taken);

  const { data, error } = await supabase
    .from("products")
    .insert({
      idea_id: idea.id,
      name: idea.name,
      slug,
      status: "pending",
    })
    .select("*")
    .single();
  if (error) throw error;

  await supabase.from("ideas").update({ status: "approved" }).eq("id", idea.id);
  return data as Product;
}

/** Count products that are actively building or running (against max_products). */
export async function countActiveProducts(): Promise<number> {
  const supabase = createAdminClient();
  const { count, error } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .in("status", ["pending", "building", "running"]);
  if (error) throw error;
  return count ?? 0;
}
