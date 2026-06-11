import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Poll a job's status + log (used by the live log viewer). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("id, type, status, log, exit_code, started_at, finished_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });

  return NextResponse.json(data);
}
