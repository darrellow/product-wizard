import { NextResponse } from "next/server";
import { createJob } from "@/lib/queue";
import { createAdminClient } from "@/lib/supabase/admin";

/** Manually trigger idea generation (dashboard button). */
export async function POST() {
  // Avoid piling up duplicate idea-gen jobs.
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("jobs")
    .select("id")
    .eq("type", "idea_gen")
    .in("status", ["queued", "running"])
    .limit(1);

  if (data && data.length > 0) {
    return NextResponse.json({ jobId: data[0].id, alreadyRunning: true });
  }

  const jobId = await createJob("idea_gen");
  return NextResponse.json({ jobId });
}
