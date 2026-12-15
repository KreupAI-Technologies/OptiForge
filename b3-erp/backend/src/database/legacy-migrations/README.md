# Legacy migrations (not run)

These three files predate the 2026-12-15 baseline and were never a complete or
ordered history: the live schema was built with `DB_SYNCHRONIZE` and the SQL in
`prisma/manual/`. They are kept for reference only and are not on any
migration path.

The schema now starts from `src/database/migrations/1797292800000-Baseline.ts`.
See `docs/database-migrations.md`.
