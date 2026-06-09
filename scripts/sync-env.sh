#!/usr/bin/env bash
# Pull the real local Supabase keys from `supabase status` into .env.local.
# Safe to re-run; it rewrites only the three Supabase key lines.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! npx supabase status >/dev/null 2>&1; then
  echo "Supabase is not running. Start it first: npm run db:start" >&2
  exit 1
fi

eval "$(npx supabase status -o env 2>/dev/null)"

ENV_FILE=".env.local"
[ -f "$ENV_FILE" ] || cp .env.local.example "$ENV_FILE"

set_kv() {
  local key="$1" val="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    # Use a temp file to avoid sed delimiter issues with JWTs.
    grep -v "^${key}=" "$ENV_FILE" > "$ENV_FILE.tmp"
    mv "$ENV_FILE.tmp" "$ENV_FILE"
  fi
  echo "${key}=${val}" >> "$ENV_FILE"
}

set_kv NEXT_PUBLIC_SUPABASE_URL "${API_URL:-http://127.0.0.1:54321}"
set_kv NEXT_PUBLIC_SUPABASE_ANON_KEY "${ANON_KEY:-}"
set_kv SUPABASE_SERVICE_ROLE_KEY "${SERVICE_ROLE_KEY:-}"

echo "✓ Wrote Supabase keys into $ENV_FILE"
