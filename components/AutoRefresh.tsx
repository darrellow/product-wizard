"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Periodically refreshes server data so job/build status stays live. */
export function AutoRefresh({ intervalMs = 5000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(t);
  }, [router, intervalMs]);
  return null;
}
