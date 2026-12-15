# Database migrations (NestJS backend)

Since 2026-12-15 the schema of `b3-erp/backend` is managed only by TypeORM
migrations. Before that it was built by `DB_SYNCHRONIZE=true` plus ~100
hand-written SQL files in `prisma/manual/`, so no two databases were guaranteed
to match and a new one couldn't be rebuilt from the repository alone.

## Where things are

| What | Where |
|---|---|
| Connection settings used by the app, the CLI and CI | `src/database/data-source.ts` |
| Migrations | `src/database/migrations/` |
| Baseline (every table as of 2026-12-15) | `src/database/migrations/1797292800000-Baseline.ts` |
| Migrations table | `typeorm_migrations` |
| Old, unused migration files | `src/database/legacy-migrations/` |

`DATABASE_URL` is used when set. Otherwise the `DB_HOST`, `DB_PORT`,
`DB_USERNAME`, `DB_PASSWORD` and `DB_DATABASE` variables are used. Set
`DB_SSL=false` for a local database reached through `DATABASE_URL`.

## Everyday commands

```bash
cd b3-erp/backend
npm run migration:status                 # what has run
npm run migration:run                    # apply pending migrations
npm run migration:revert                 # undo the last one
npm run migration:generate -- src/database/migrations/AddInvoiceDueIndex
npm run migration:check                  # on an EMPTY database: run all, then compare with the entities
```

Changing an entity? Generate a migration in the same PR. CI runs
`migration:check` on an empty database and fails when an entity change has no
migration.

## New database

```bash
npm run migration:run
```

This creates all 682 tables from the baseline and then applies later
migrations. Seeders run on boot as before.

## Existing database (demo on Neon, anything built with synchronize or prisma/manual)

Do **not** run the baseline there: its tables already exist. Instead:

1. Bring it up to date with the old path one last time: `npm run db:manual`.
2. Record the baseline as applied:
   ```bash
   npm run migration:baseline:mark
   ```
   This first lists every difference between that database and the entities,
   and records nothing if there are any. Review them. Then either fix them with a
   migration, or re-run with `-- --force` to record the baseline anyway and fix
   them afterwards.
3. From then on, use `npm run migration:run` for every deploy.

## Running migrations on deploy

Set `DB_MIGRATIONS_RUN=true` to make the app apply pending migrations at
startup. Alternatively, run `npm run migration:run` as a release step before
starting the new version. Keep `DB_SYNCHRONIZE=false` everywhere except
throwaway local databases.

## prisma/manual

The SQL files there are frozen. Don't add new ones: write a TypeORM migration
instead. `npm run db:manual` stays available only for step 1 above.
