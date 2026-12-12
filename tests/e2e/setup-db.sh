#!/usr/bin/env bash
# Prepara un database locale usa-e-getta per i test end-to-end.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${E2E_DB:-qdg_e2e}
dropdb --if-exists "$DB"
createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/sql/00_supabase_stub.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -c "alter table auth.users add column password_hash text"
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
echo "Database $DB pronto"
