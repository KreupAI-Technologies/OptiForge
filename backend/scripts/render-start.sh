#!/usr/bin/env bash
# Render start command. Starts the API; with DB_CATCH_UP set, first brings an
# existing database (built before the TypeORM baseline, such as the Neon demo)
# up to date. See docs/database-migrations.md, "Existing database".
#
#   DB_CATCH_UP=check  list how the database differs from the entities; change nothing
#   DB_CATCH_UP=apply  db:manual, record the baseline (even with differences), run migrations
#   DB_CATCH_UP=fresh  for a new, empty database: run the migrations, load the
#                      demo seed (prisma/demo-seed) once the app has provisioned
#                      the demo company. Seed files are idempotent.
#   DB_CATCH_UP=seed   run only the demo seed files named in DB_SEED_FILES (space
#                      separated, for example 47_all_screens.sql), then start
#
# DATABASE_NAME points the app at another database on the DATABASE_URL server,
# created when missing (the original database is left as it is). Remove
# DATABASE_NAME to switch back.
#
# Unset DB_CATCH_UP after one successful run; later deploys use DB_MIGRATIONS_RUN.
set -uo pipefail
export TS_NODE_TRANSPILE_ONLY=true
SEED_DIR=prisma/demo-seed

if [ -n "${DATABASE_NAME:-}" ]; then
  node scripts/db/ensure-database.js || exit 1
  DATABASE_URL="$(node scripts/db/use-database.js)" || exit 1
  export DATABASE_URL
  echo "[db] using database ${DATABASE_NAME}"
fi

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
  fresh)
    set -e
    echo "[db-catch-up] fresh: migrations"
    npx typeorm migration:run -d dist/database/data-source.js
    echo "[db-catch-up] fresh: anchor company"
    node scripts/db/run-sql-files.js "$SEED_DIR/00_company.sql"
    set +e
    # Company provisioning (reference + demo masters) and the admin seeder run
    # at boot; the remaining seed files read what they create.
    export SEED_ON_BOOT=true SEED_DEMO_DATA=true
    node dist/main &
    APP_PID=$!
    node -e '
      const port = process.env.PORT || 3001;
      const { clientFor } = require("./scripts/db/pg-connect");
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      (async () => {
        for (let i = 0; i < 180; i++) {
          try {
            const r = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
            if (r.ok) {
              const c = clientFor(process.env.DATABASE_URL);
              await c.connect();
              const n = (await c.query(`SELECT count(*)::int AS n FROM it_users WHERE "isSystemAdmin"`)).rows[0].n;
              await c.end();
              if (n > 0) return console.log("[db-catch-up] app up, admin present");
            }
          } catch {}
          await sleep(5000);
        }
        console.error("[db-catch-up] app not ready after 15 min"); process.exit(1);
      })();' \
      && node scripts/db/run-sql-files.js $(ls "$SEED_DIR"/[0-9]*.sql | grep -v '/00_company.sql') \
      && echo "[db-catch-up] fresh finished" \
      || echo "[db-catch-up] fresh: demo seed failed (the app keeps running)"
    wait "$APP_PID"
    exit $?
    ;;
  seed)
    for f in ${DB_SEED_FILES:-}; do
      node scripts/db/run-sql-files.js "$SEED_DIR/$(basename "$f")" \
        || echo "[db-catch-up] seed: $f failed, nothing of it was kept (the app still starts)"
    done
    echo "[db-catch-up] seed finished"
    ;;
  *) echo "[db-catch-up] unknown DB_CATCH_UP='${DB_CATCH_UP}', skipping" ;;
esac

exec node dist/main
