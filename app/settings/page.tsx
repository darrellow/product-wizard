import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { SettingsForm } from "@/components/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const settings = await getSettings();

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6 flex items-center gap-3">
        <Link href="/" className="text-sm text-accent hover:underline">
          ← Dashboard
        </Link>
        <h1 className="text-lg font-semibold">Settings</h1>
      </div>
      <SettingsForm initial={settings} />
    </main>
  );
}
