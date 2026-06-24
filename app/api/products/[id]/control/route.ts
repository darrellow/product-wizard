import { NextResponse } from "next/server";
import { getProduct, updateProduct } from "@/lib/products";
import { createJob } from "@/lib/queue";
import { startProduct, stopProduct } from "@/lib/pm2";

type Action = "start" | "stop" | "rebuild";

/** Control a built product: start / stop / rebuild. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const { action } = (await req.json()) as { action: Action };
  const product = await getProduct(id);
  if (!product) {
    return NextResponse.json({ error: "product not found" }, { status: 404 });
  }

  switch (action) {
    case "stop": {
      await stopProduct(product.slug);
      await updateProduct(id, { status: "stopped" });
      return NextResponse.json({ ok: true, status: "stopped" });
    }
    case "start": {
      if (!product.repo_path || !product.app_port) {
        return NextResponse.json(
          { error: "product has not been built yet" },
          { status: 409 },
        );
      }
      const res = await startProduct(
        product.slug,
        product.repo_path,
        product.app_port,
      );
      if (!res.ok) {
        return NextResponse.json({ error: res.detail }, { status: 500 });
      }
      await updateProduct(id, { status: "running" });
      return NextResponse.json({ ok: true, status: "running" });
    }
    case "rebuild": {
      await updateProduct(id, { status: "pending", error: null });
      const jobId = await createJob("product_build", id);
      await updateProduct(id, { build_job_id: jobId });
      return NextResponse.json({ ok: true, jobId });
    }
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
}
