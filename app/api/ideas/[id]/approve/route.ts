import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createProductFromIdea, countActiveProducts } from "@/lib/products";
import { createJob } from "@/lib/queue";
import { getSettings } from "@/lib/settings";
import type { Idea } from "@/lib/types";

/** Approve an idea → create a product and enqueue its build job. */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = createAdminClient();
  const { data: idea, error } = await supabase
    .from("ideas")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!idea) {
    return NextResponse.json({ error: "idea not found" }, { status: 404 });
  }
  if (idea.status === "approved") {
    return NextResponse.json({ error: "already approved" }, { status: 409 });
  }

  const settings = await getSettings();
  const active = await countActiveProducts();
  if (active >= settings.max_products) {
    return NextResponse.json(
      { error: `max_products (${settings.max_products}) reached` },
      { status: 429 },
    );
  }

  const product = await createProductFromIdea(idea as Idea);
  const jobId = await createJob("product_build", product.id);
  await supabase.from("products").update({ build_job_id: jobId }).eq("id", product.id);

  return NextResponse.json({ productId: product.id, jobId });
}
