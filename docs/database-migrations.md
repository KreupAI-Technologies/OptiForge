# Database migrations (NestJS backend)

Since 2026-12-15 the schema of `backend` is managed only by TypeORM
migrations, including the tables that only Prisma reads and writes. Before that it was built by `DB_SYNCHRONIZE=true` plus ~100
hand-written SQL files in `prisma/manual/`, so no two databases were guaranteed
to match and a new one couldn't be rebuilt from the repository alone.

## Where things are

| What | Where |
|---|---|
| Connection settings used by the app, the CLI and CI | `src/database/data-source.ts` |
| Migrations | `src/database/migrations/` |
| Baseline (every table as of 2026-12-15) | `src/database/migrations/1797292800000-Baseline.ts` |
| Migrations table | `typeorm_migrations` |
| Tables, columns and foreign keys only Prisma uses | `src/database/migrations/1797366800000-PrismaOwnedSchema.ts` |
| Prisma connection URL (built from the same variables) | `src/database/prisma-url.ts` |
| Old, unused migration files | `src/database/legacy-migrations/` |

`DATABASE_URL` is used when set. Otherwise the `DB_HOST`, `DB_PORT`,
`DB_USERNAME`, `DB_PASSWORD` and `DB_DATABASE` variables are used. Set
`DB_SSL=false` for a local database reached through `DATABASE_URL`. Prisma
uses the same variables (`prismaDatabaseUrl()`), so a deployment that only sets
`DB_*` works for both data layers; TLS follows `DB_SSL` / `DB_SSL_CA_FILE`.

## Everyday commands

```bash
cd backend
npm run migration:status                 # what has run
npm run migration:run                    # apply pending migrations
npm run migration:revert                 # undo the last one
npm run migration:generate -- src/database/migrations/AddInvoiceDueIndex
npm run migration:check                  # on an EMPTY database: run all, then compare with the entities
```

Changing an entity? Generate a migration in the same PR. `migration:check`
runs on an empty database and fails when an entity change has no migration. It
then checks every Prisma model against the resulting schema: the table and
each column must exist with a type Prisma can read and write, and no required
column may be missing from the model.

## Prisma and TypeORM share the database

About half the data access goes through Prisma (`prisma/schema.prisma`), on
the same database. Prisma does **not** migrate it: never run `prisma migrate`
or `prisma db push` against a real database.

- Changing a Prisma model? Write a TypeORM migration for the table change
  (`npm run migration:create -- src/database/migrations/<Name>`), then run
  `migration:check` on an empty database.
- `prisma migrate diff --from-url <db> --to-schema-datamodel prisma/schema.prisma --script`
  shows the SQL Prisma would want; copy only the statements you need.
- Where both layers map the same table, use the database's column names
  (`@map`) and types (`@db.Date`, `@db.Time(6)`, `Int` for integer columns).
- `migration:generate` lists the Prisma-only columns as drops: delete those
  lines (the schema check in `migration:check` already ignores them).

## New database

```bash
npm run migration:run
```

This creates every table (TypeORM and Prisma) from the migrations. Seeders run on boot as before.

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
3. From then on, use `npm run migration:run` for every deploy. The migrations
   after the baseline are written to run on such a database too: the Prisma
   tables and columns are created only where missing, and column type changes
   keep the data (a value that isn't a valid date or number becomes NULL).

The start script `backend/scripts/render-start.sh` runs these steps for you in
a checkout with the development packages (the backend image has none, so there
only `fresh` and `seed` below work): set `DB_CATCH_UP=check` to see the differences in the
log without changing anything, then `DB_CATCH_UP=apply` to run steps 1-3 once
(take a backup, or note the time for a point-in-time restore, first). Remove the
variable afterwards.

`DB_CATCH_UP=fresh` with `DATABASE_NAME=<name>` builds a new database beside
the old one instead: it creates `<name>` on the same server, runs every
migration, loads `prisma/demo-seed` once the app has provisioned the demo
company (`scripts/db/run-sql-files.js` runs the psql-style files without psql),
and leaves the original database untouched. Remove `DATABASE_NAME` to switch
back to the original.

`DB_CATCH_UP=seed` with `DB_SEED_FILES=<file> <file>` loads only the named files
from `prisma/demo-seed` into the current database, for example after a new demo
file was added. Remove both variables afterwards.

## Running migrations on deploy

Set `DB_MIGRATIONS_RUN=true` to make the app apply pending migrations at
startup. Alternatively, run `npm run migration:run` as a release step before
starting the new version. Keep `DB_SYNCHRONIZE=false` everywhere except
throwaway local databases.

## prisma/manual

The SQL files there are frozen. Don't add new ones: write a TypeORM migration
instead. `npm run db:manual` stays available only for step 1 above.
