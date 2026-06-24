"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { JobLogViewer } from "@/components/JobLogViewer";
import type { Product, ProductStatus } from "@/lib/types";

const STATUS_COLOR: Record<ProductStatus, string> = {
  pending: "text-amber-400",
  building: "text-amber-400",
  running: "text-emerald-400",
  failed: "text-red-400",
  stopped: "text-muted",
};

export function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [showLog, setShowLog] = useState(false);

  async function control(action: "start" | "stop" | "rebuild") {
    setBusy(true);
    await fetch(`/api/products/${product.id}/control`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    setBusy(false);
    router.refresh();
  }

  const isBuilding = product.status === "pending" || product.status === "building";

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-start justify-between">
        <h3 className="text-base font-semibold">{product.name}</h3>
        <span className={`text-xs ${STATUS_COLOR[product.status]}`}>
          ● {product.status}
        </span>
      </div>

      {product.subdomain && (
        <a
          href={`https://${product.subdomain}`}
          target="_blank"
          rel="noreferrer"
          className="mt-1 text-sm text-accent hover:underline"
        >
          {product.subdomain}
        </a>
      )}

      <div className="mt-2 space-y-0.5 text-xs text-muted">
        {product.app_port && <p>port {product.app_port}</p>}
        {product.repo_path && <p className="truncate">{product.repo_path}</p>}
      </div>

      {product.error && (
        <p className="mt-2 line-clamp-3 text-xs text-red-400">{product.error}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {product.build_job_id && (
          <button
            onClick={() => setShowLog(true)}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground"
          >
            {isBuilding ? "View build log" : "Logs"}
          </button>
        )}
        {product.status === "running" && (
          <button
            onClick={() => control("stop")}
            disabled={busy}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
          >
            Stop
          </button>
        )}
        {product.status === "stopped" && (
          <button
            onClick={() => control("start")}
            disabled={busy}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
          >
            Start
          </button>
        )}
        {!isBuilding && (
          <button
            onClick={() => control("rebuild")}
            disabled={busy}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
          >
            Rebuild
          </button>
        )}
      </div>

      {showLog && product.build_job_id && (
        <JobLogViewer
          jobId={product.build_job_id}
          onClose={() => setShowLog(false)}
        />
      )}
    </div>
  );
}
