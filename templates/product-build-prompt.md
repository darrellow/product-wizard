You are building a production-quality MVP web app from scratch in the CURRENT
directory (which is EMPTY). Work autonomously end to end: scaffold, implement,
and make it build.

## Product
- Name: {{PRODUCT_NAME}}
- Problem it solves: {{PROBLEM}}
- MVP features (implement ALL of these):
{{MVP_FEATURES}}
- Monetization: {{MONETIZATION}}

## Required stack (do not substitute)
- **Next.js (App Router) + TypeScript + Tailwind** — create the app in THIS
  directory (e.g. `npx create-next-app@latest . --ts --tailwind --app --yes`,
  or write files directly).
- **Supabase** for database + auth. Write your database schema as timestamped
  SQL migration files in `./supabase/migrations/` (e.g.
  `supabase/migrations/0001_init.sql`) with tables + RLS.
  - DO NOT run `supabase init` and DO NOT create or edit `supabase/config.toml`.
    The orchestrator writes `supabase/config.toml` (with the correct ports) and
    `.env.local` AFTER you finish, then runs `supabase start` + applies your
    migrations. Just create the `supabase/migrations/` files.
- **Stripe in TEST/SANDBOX mode** for payments. Read keys from `.env.local` at
  runtime. Implement Checkout + webhook handling, guarded so the app still builds
  and runs if the keys are empty.

## Environment contract (the orchestrator injects `.env.local` after your run)
- App listens on port {{APP_PORT}} in production (`npm run start -- -p {{APP_PORT}}`).
- `NEXT_PUBLIC_SUPABASE_URL` will be {{SUPABASE_API_URL}}
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
  `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` will be provided.
- Reference these via `process.env`. NEVER hardcode keys or ports, and NEVER
  throw at module top-level because an env var is missing.

## Hard requirements (the build is verified automatically)
1. `npm install` then `npm run build` MUST succeed with no errors. (You may run
   them yourself to check; the env file may not exist yet during your run, so the
   build must not depend on env values being present at build time.)
2. `npm run start -- -p {{APP_PORT}}` must boot and serve the homepage.
3. Use proper server/client component boundaries; guard Supabase/Stripe clients
   so missing env at build time never breaks the build.
4. Provide a clear landing page describing the product, plus the working MVP
   features behind Supabase auth where appropriate.

## Agent context files (generate these yourself)
Before finishing, write three docs at the repo root so future agents (and humans)
have context on this codebase. Base them on what you actually built:
- `README.md` — what the product is, the problem it solves, the stack, how to
  run it locally (install, env, dev/build/start), and a map of the MVP features.
- `CLAUDE.md` — concise instructions for Claude Code working in this repo:
  architecture, conventions, where things live, and any gotchas.
- `AGENTS.md` — agent-facing guidance (may overlap with CLAUDE.md). `CLAUDE.md`
  may simply be `@AGENTS.md` if you keep the shared guidance in `AGENTS.md`.

## Deliverable
A complete, building Next.js app in this directory with:
- The MVP features implemented and reachable from the UI.
- `supabase/migrations/*.sql` defining all tables + RLS.
- Stripe test-mode checkout wired to at least one paid plan.
- `README.md`, `CLAUDE.md`, and `AGENTS.md` at the repo root (see above).
When finished, briefly summarize what you built and how the features map to the
requirements.
