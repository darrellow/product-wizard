"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Idea } from "@/lib/types";

export function IdeaCard({ idea }: { idea: Idea }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "approve" | "reject") {
    setBusy(action);
    setError(null);
    const res = await fetch(`/api/ideas/${idea.id}/${action}`, {
      method: "POST",
    });
    setBusy(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Request failed");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-surface p-5">
      <h3 className="text-base font-semibold">{idea.name}</h3>
      <p className="mt-2 text-sm text-muted">{idea.problem}</p>

      <div className="mt-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          MVP features
        </p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
          {idea.mvp_features?.map((f, i) => <li key={i}>{f}</li>)}
        </ul>
      </div>

      <div className="mt-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Monetization
        </p>
        <p className="mt-1 text-sm">{idea.monetization}</p>
      </div>

      {idea.sources?.length > 0 && (
        <div className="mt-3 text-xs text-muted">
          <span className="font-medium">Sources: </span>
          {idea.sources.map((s, i) => (
            <span key={i}>
              {s.url ? (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  {s.title}
                </a>
              ) : (
                s.title
              )}
              {i < idea.sources.length - 1 ? ", " : ""}
            </span>
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          onClick={() => act("approve")}
          disabled={busy !== null}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy === "approve" ? "Approving…" : "Approve & build"}
        </button>
        <button
          onClick={() => act("reject")}
          disabled={busy !== null}
          className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
        >
          {busy === "reject" ? "…" : "Reject"}
        </button>
      </div>
    </div>
  );
}
