#!/usr/bin/env bash
# Esegue migrazioni e test SQL su un PostgreSQL locale usa-e-getta.
# Uso: PGHOST=... PGUSER=... tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-qdg_test}
dropdb --if-exists "$DB"
createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/sql/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "→ migrazione $f"
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
for f in tests/sql/[1-9]*.sql; do
  echo "→ test $f"
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
echo "✅ Tutti i test SQL superati"
