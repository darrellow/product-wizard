import { createAdminClient } from "@/lib/supabase/admin";
import { TopBar } from "@/components/TopBar";
import { IdeaCard } from "@/components/IdeaCard";
import { ProductCard } from "@/components/ProductCard";
import { AutoRefresh } from "@/components/AutoRefresh";
import type { Idea, Product } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = createAdminClient();

  const [{ data: ideas }, { data: products }] = await Promise.all([
    supabase
      .from("ideas")
      .select("*")
      .eq("status", "new")
      .order("created_at", { ascending: false }),
    supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  const ideaList = (ideas ?? []) as Idea[];
  const productList = (products ?? []) as Product[];

  return (
    <div>
      <AutoRefresh />
      <TopBar />

      <main className="mx-auto max-w-6xl px-6 py-8">
        <Section
          title="Products"
          count={productList.length}
          empty="No products yet. Approve an idea to build one."
        >
          {productList.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </Section>

        <Section
          title="New ideas"
          count={ideaList.length}
          empty="No pending ideas. Click “Generate ideas” to create some."
        >
          {ideaList.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} />
          ))}
        </Section>
      </main>
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-12">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">
        {title} <span className="text-muted/60">({count})</span>
      </h2>
      {count === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
          {empty}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {children}
        </div>
      )}
    </section>
  );
}
