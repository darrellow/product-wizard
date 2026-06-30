# Product Wizard

An autonomous product factory. A dashboard generates SaaS product ideas from live
market signals (Product Hunt launches, tech/product trends) using headless Claude
Code, lets you approve the good ones, then **builds, runs, and serves** each
approved product as a real Next.js + Supabase + Stripe app on its own subdomain.

With `domain.com` as the example base domain, the dashboard runs at
`dashboard.domain.com` and each product runs at `<slug>.domain.com`.

## How it works

```
Next.js dashboard ──enqueues jobs──► Supabase (local) ◄──reads/updates── Orchestrator (PM2)
   UI + API routes                    ideas/products/jobs/ports            node-cron + serial queue
                                                                           │
                                            idea_gen ──► claude -p (WebSearch) ──► structured ideas
                                            product_build ──► claude -p (Opus 4.8) in ~/<slug>
                                                          ──► ports ──► supabase stack ──► PM2 ──► nginx
```

- **Idea generation** runs `claude -p` with WebSearch/WebFetch and stores
  validated `{name, problem, mvp_features, monetization, sources}` ideas.
- **Builds run serially** on the logged-in Claude **Max** subscription (a job
  queue), so rate limits are respected — one product builds at a time.
- Each product gets an **app port** + a lean **Supabase port block**, a generated
  `.env.local` (Supabase local keys + Stripe **test** keys), runs under **PM2**,
  and is exposed via an **nginx** subdomain.

## Layout

| Path                  | What                                                       |
| --------------------- | ---------------------------------------------------------- |
| `app/`                | Next.js dashboard (App Router) + API routes                |
| `lib/`                | supabase clients, claude runner, queue, ports, nginx, pm2  |
| `orchestrator/`       | worker: `index.ts`, `ideaGen.ts`, `buildProduct.ts`        |
| `supabase/`           | dashboard's own local stack + migrations                   |
| `templates/`          | idea-gen / build prompts, nginx + product config templates |
| `scripts/`            | `setup.sh`, `infra-runbook.md`, env helpers                |
| `ecosystem.config.js` | PM2 apps: `dashboard` + `orchestrator`                     |

## Setup

See **[scripts/infra-runbook.md](scripts/infra-runbook.md)** for the full host
setup (sudo install, DNS, wildcard TLS). Local dev quickstart:

```bash
# Install Node, Docker, nginx, certbot, PM2, and the Supabase CLI using your domain.
sudo BASE_DOMAIN=domain.com bash scripts/setup.sh
cp .env.local.example .env.local   # set BASE_DOMAIN to the same domain
npm install
npm run db:start             # local Supabase (needs Docker)
npm run sync-env             # capture real Supabase keys
npm run dev                  # dashboard at http://localhost:3000
npm run orchestrator         # in another terminal: the build/idea worker
```

## Notes

- Claude-built products are non-deterministic; the build runs an automated
  verify (`npm run build`) with one fix pass before marking a product `failed`.
- Heavy serial builds may pause on Max usage limits — the queue waits.
- Each product runs its own Supabase Docker stack; stop idle products to reclaim
  resources, and tune **Max active products** in Settings.
