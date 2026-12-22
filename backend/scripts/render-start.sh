#!/usr/bin/env bash
# Render start command. Starts the API; with DB_CATCH_UP set, first brings an
# existing database (built before the TypeORM baseline, such as the Neon demo)
# up to date. See docs/database-migrations.md, "Existing database".
#
#   DB_CATCH_UP=check  list how the database differs from the entities; change nothing
#   DB_CATCH_UP=apply  db:manual, record the baseline (even with differences), run migrations
#
# Unset it again after one successful apply; later deploys use DB_MIGRATIONS_RUN.
set -uo pipefail
export TS_NODE_TRANSPILE_ONLY=true

case "${DB_CATCH_UP:-}" in
  "") ;;
  check)
    echo "[db-catch-up] check: manual SQL still pending"
    npx ts-node prisma/manual/run-manual-migrations.ts --dry-run || echo "[db-catch-up] manual status failed ($?)"
    echo "[db-catch-up] check: differences from the entities"
    npx ts-node -P tsconfig.json scripts/migrations/mark-baseline.ts
    echo "[db-catch-up] check finished (exit $?)"
    ;;
  apply)
    set -e
    echo "[db-catch-up] apply: manual SQL"
    npx ts-node prisma/manual/run-manual-migrations.ts
    echo "[db-catch-up] apply: record baseline"
    npx ts-node -P tsconfig.json scripts/migrations/mark-baseline.ts --force
    echo "[db-catch-up] apply: migrations"
    npx typeorm migration:run -d dist/database/data-source.js
    echo "[db-catch-up] apply finished"
    set +e
    ;;
  *) echo "[db-catch-up] unknown DB_CATCH_UP='${DB_CATCH_UP}', skipping" ;;
esac

exec node dist/main
