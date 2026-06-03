/**
 * PUBLIC Supabase config — safe to ship in the browser bundle.
 *
 * This module deliberately contains NO service-role key. Client Components must
 * import from here (not from `@/lib/env`), otherwise the service key constant in
 * that module gets inlined into client JS by the bundler and leaked to browsers.
 *
 * The anon key below is the well-known Supabase *local dev* default (a
 * deterministic JWT signed with the default local JWT secret). It is NOT secret
 * and is safe to commit. If your CLI prints a different key, run
 * `npm run sync-env` to write the real value into .env.local.
 */

export const LOCAL_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

export const publicEnv = {
  supabaseUrl:
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
  supabaseAnonKey:
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? LOCAL_SUPABASE_ANON_KEY,
};
