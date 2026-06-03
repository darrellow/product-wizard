/**
 * Resolved environment for talking to the local Supabase stack.
 *
 * SERVER-ONLY. This module holds the service-role key constant, so importing it
 * into a Client Component would inline that key into the browser bundle. Client
 * code must import the public values from `@/lib/env-public` instead.
 *
 * The anon/service keys below are the well-known Supabase *local dev* defaults
 * (deterministic JWTs signed with the default local JWT secret). They are NOT
 * secret and are safe to commit for local development. If your CLI prints
 * different keys, run `npm run sync-env` to write the real values into .env.local.
 */
import { publicEnv, LOCAL_SUPABASE_ANON_KEY } from "@/lib/env-public";

const LOCAL_SERVICE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

export const env = {
  // Server-side code (Server Components, Route Handlers, middleware, admin
  // scripts) talks to Supabase over the loopback gateway — never the public
  // hostname. This must stay internal: the public URL in `publicEnv` is for the
  // *browser* bundle, where 127.0.0.1 would point at the visitor's own machine.
  supabaseUrl: process.env.SUPABASE_INTERNAL_URL ?? "http://127.0.0.1:54321",
  supabaseAnonKey: publicEnv.supabaseAnonKey,
  supabaseServiceKey:
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? LOCAL_SERVICE_KEY,
};

/** Local keys, exported for injection into generated product .env files. */
export { LOCAL_SUPABASE_ANON_KEY };
export const LOCAL_SUPABASE_SERVICE_KEY = LOCAL_SERVICE_KEY;
