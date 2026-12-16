#!/usr/bin/env bash
# Esegue l'intero test end-to-end in locale:
# database usa-e-getta → finto Supabase → build dell'app → scenario in Chrome.
# Requisiti: PostgreSQL locale, Google Chrome (CHROME_PATH), dipendenze npm installate.
set -euo pipefail
cd "$(dirname "$0")/../.."
export E2E_DB=${E2E_DB:-qdg_e2e}
FAKE_PORT=${FAKE_PORT:-54321}
APP_PORT=${APP_PORT:-3100}
DB_URL=${E2E_DATABASE_URL:-"postgresql:///$E2E_DB?host=/var/run/postgresql&user=$(whoami)"}

cleanup() { [[ -n "${FAKE_PID:-}" ]] && kill "$FAKE_PID" 2>/dev/null || true; [[ -n "${APP_PID:-}" ]] && kill "$APP_PID" 2>/dev/null || true; }
trap cleanup EXIT

tests/e2e/setup-db.sh
PORT=$FAKE_PORT DATABASE_URL="$DB_URL" node tests/e2e/fake-supabase.mjs > /tmp/qdg-fake.log 2>&1 &
FAKE_PID=$!
sleep 1
KEY=$(grep ANON_KEY /tmp/qdg-fake.log | cut -d= -f2)

NEXT_PUBLIC_SUPABASE_URL="http://localhost:$FAKE_PORT" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$KEY" \
  NEXT_TELEMETRY_DISABLED=1 npx next build > /tmp/qdg-build.log 2>&1 || { tail -30 /tmp/qdg-build.log; exit 1; }
NEXT_PUBLIC_SUPABASE_URL="http://localhost:$FAKE_PORT" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$KEY" \
  node node_modules/next/dist/bin/next start -p "$APP_PORT" > /tmp/qdg-app.log 2>&1 &
APP_PID=$!
for i in $(seq 1 30); do curl -s -o /dev/null "http://localhost:$APP_PORT/login" && break; sleep 0.5; done

BASE_URL="http://localhost:$APP_PORT" node tests/e2e/scenario.mjs
BASE_URL="http://localhost:$APP_PORT" node tests/e2e/rivalry.mjs
