import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Reject an idea (hide it from the active list). */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("ideas")
    .update({ status: "rejected" })
    .eq("id", id);
  if (error) throw error;

  return NextResponse.json({ ok: true });
}
