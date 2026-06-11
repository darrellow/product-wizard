"use client";

import { useEffect, useRef, useState } from "react";
import type { JobStatus } from "@/lib/types";

interface JobData {
  status: JobStatus;
  log: string;
  exit_code: number | null;
}

/** Polls a job's log endpoint and renders it in a scrolling panel. */
export function JobLogViewer({
  jobId,
  onClose,
}: {
  jobId: string;
  onClose: () => void;
}) {
  const [job, setJob] = useState<JobData | null>(null);
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let active = true;
    async function poll() {
      const res = await fetch(`/api/jobs/${jobId}/logs`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as JobData;
      if (!active) return;
      setJob(data);
      if (data.status === "succeeded" || data.status === "failed") {
        clearInterval(timer);
      }
    }
    const timer = setInterval(poll, 1500);
    poll();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [jobId]);

  useEffect(() => {
    const el = preRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [job?.log]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[80vh] w-full max-w-3xl flex-col rounded-2xl border border-border bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">Job log</span>
            {job && <StatusPill status={job.status} />}
          </div>
          <button
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-muted hover:text-foreground"
          >
            Close
          </button>
        </div>
        <pre
          ref={preRef}
          className="flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed text-muted"
        >
          {job?.log || "Waiting for output…"}
        </pre>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: JobStatus }) {
  const color =
    status === "succeeded"
      ? "text-emerald-400"
      : status === "failed"
        ? "text-red-400"
        : "text-amber-400";
  return <span className={`text-xs ${color}`}>● {status}</span>;
}
