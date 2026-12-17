#!/usr/bin/env bash
# Runs the schema tests against a plain local Postgres (16+) with a minimal
# stand-in for Supabase's auth schema. Usage:
#   PGHOST=... PGPORT=... PGUSER=postgres ./supabase/tests/local/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"

fresh_db() {
  psql -q -d postgres -c "drop database if exists bcrm_test" -c "create database bcrm_test" 2>/dev/null
  psql -v ON_ERROR_STOP=1 -q -d bcrm_test -f "$here/00_supabase_stub.sql" >/dev/null
  for m in "$here"/../../migrations/*.sql; do
    psql -v ON_ERROR_STOP=1 -q -d bcrm_test -1 -f "$m"
  done
}

fresh_db
out=$(psql -d bcrm_test -At -f "$here/10_booking_rules_test.sql" 2>&1)
echo "$out" | grep -E "NOTICE|ERROR|PASSED"
echo "$out" | grep -q "ALL TESTS PASSED"
PGDATABASE=bcrm_test bash "$here/20_concurrency_test.sh"
