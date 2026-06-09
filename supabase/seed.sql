-- Seed data for local development.
-- The single admin auth user is created separately (version-robust) via the
-- GoTrue admin API: `npm run create-admin`. See scripts/create-admin.mjs.
--
-- The settings singleton row is inserted by the initial migration, so there is
-- nothing to seed here yet. This file is intentionally minimal.
select 1;
