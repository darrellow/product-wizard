"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JobLogViewer } from "@/components/JobLogViewer";

export function TopBar() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    try {
      const res = await fetch("/api/ideas/generate", { method: "POST" });
      const data = await res.json();
      if (data.jobId) setJobId(data.jobId);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="flex items-center justify-between border-b border-border px-6 py-4">
      <div>
        <h1 className="text-lg font-semibold">Product Wizard</h1>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={generate}
          disabled={busy}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Starting…" : "✨ Generate ideas"}
        </button>
        <Link
          href="/settings"
          className="rounded-lg border border-border px-3 py-2 text-sm text-muted hover:text-foreground"
        >
          Settings
        </Link>
      </div>
      {jobId && (
        <JobLogViewer jobId={jobId} onClose={() => setJobId(null)} />
      )}
    </header>
  );
}
