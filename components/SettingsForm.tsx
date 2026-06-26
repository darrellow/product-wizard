"use client";

import { useState } from "react";
import type { Settings } from "@/lib/types";

export function SettingsForm({ initial }: { initial: Settings }) {
  const [form, setForm] = useState({
    idea_gen_cron: initial.idea_gen_cron,
    ideas_per_run: initial.ideas_per_run,
    max_products: initial.max_products,
    stripe_test_secret: initial.stripe_test_secret ?? "",
    stripe_test_publishable: initial.stripe_test_publishable ?? "",
  });
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    setSaved(true);
  }

  const field =
    "mt-1 w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent";
  const label = "mt-4 block text-sm text-muted";

  return (
    <form
      onSubmit={save}
      className="max-w-lg rounded-2xl border border-border bg-surface p-6"
    >
      <label className={label}>Idea generation schedule (cron)</label>
      <input
        className={field}
        value={form.idea_gen_cron}
        onChange={(e) => set("idea_gen_cron", e.target.value)}
        placeholder="0 8 * * *"
      />
      <p className="mt-1 text-xs text-muted">
        Standard 5-field cron. Default <code>0 8 * * *</code> = daily at 08:00.
      </p>

      <label className={label}>Ideas per run</label>
      <input
        type="number"
        min={1}
        max={20}
        className={field}
        value={form.ideas_per_run}
        onChange={(e) => set("ideas_per_run", Number(e.target.value))}
      />

      <label className={label}>Max active products</label>
      <input
        type="number"
        min={1}
        max={100}
        className={field}
        value={form.max_products}
        onChange={(e) => set("max_products", Number(e.target.value))}
      />

      <label className={label}>Stripe test secret key</label>
      <input
        className={field}
        value={form.stripe_test_secret}
        onChange={(e) => set("stripe_test_secret", e.target.value)}
        placeholder="sk_test_…"
      />

      <label className={label}>Stripe test publishable key</label>
      <input
        className={field}
        value={form.stripe_test_publishable}
        onChange={(e) => set("stripe_test_publishable", e.target.value)}
        placeholder="pk_test_…"
      />

      <div className="mt-6 flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save settings"}
        </button>
        {saved && <span className="text-sm text-emerald-400">Saved</span>}
      </div>
    </form>
  );
}
