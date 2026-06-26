import { NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/lib/settings";
import type { Settings } from "@/lib/types";

export async function GET() {
  return NextResponse.json(await getSettings());
}

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<Settings>;
  const fields: Partial<Omit<Settings, "id">> = {};

  if (typeof body.idea_gen_cron === "string")
    fields.idea_gen_cron = body.idea_gen_cron;
  if (typeof body.ideas_per_run === "number")
    fields.ideas_per_run = body.ideas_per_run;
  if (typeof body.max_products === "number")
    fields.max_products = body.max_products;
  if (body.stripe_test_secret !== undefined)
    fields.stripe_test_secret = body.stripe_test_secret;
  if (body.stripe_test_publishable !== undefined)
    fields.stripe_test_publishable = body.stripe_test_publishable;

  await updateSettings(fields);
  return NextResponse.json({ ok: true });
}
