/**
 * For a database that already has its tables (built with DB_SYNCHRONIZE or
 * the prisma/manual SQL): record the Baseline migration as applied without
 * running it, so later migrations apply on top.
 *
 *   npm run migration:baseline:mark            # shows the differences, changes nothing if any
 *   npm run migration:baseline:mark -- --force # records it even with differences
 *
 * Differences are printed so they can be fixed (usually with a follow-up
 * migration) instead of being discovered in production.
 */
import { MIGRATIONS_TABLE } from '../../src/database/data-source';
import { connect, schemaDiff } from './schema-diff';

const BASELINE_NAME = 'Baseline1797292800000';
const BASELINE_TIMESTAMP = 1797292800000;

(async () => {
  const force = process.argv.includes('--force');
  const ds = connect();
  await ds.initialize();
  try {
    const qr = ds.createQueryRunner();
    if (!(await qr.hasTable('it_users'))) {
      console.error('This database has no application tables. Run `npm run migration:run` instead.');
      process.exit(1);
    }
    await qr.query(
      `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TABLE}" ("id" SERIAL PRIMARY KEY, "timestamp" bigint NOT NULL, "name" varchar NOT NULL)`,
    );
    const done = await qr.query(`SELECT 1 FROM "${MIGRATIONS_TABLE}" WHERE "name" = $1`, [BASELINE_NAME]);
    if (done.length) {
      console.log('Baseline is already recorded.');
      return;
    }
    const diff = await schemaDiff(ds);
    if (diff.length) {
      console.warn(`This database differs from the entities in ${diff.length} statement(s):`);
      for (const q of diff) console.warn(`  ${q}`);
      if (!force) {
        console.error('\nNothing recorded. Fix the differences or re-run with --force.');
        process.exit(2);
      }
    }
    await qr.query(`INSERT INTO "${MIGRATIONS_TABLE}" ("timestamp", "name") VALUES ($1, $2)`, [
      BASELINE_TIMESTAMP,
      BASELINE_NAME,
    ]);
    console.log('Baseline recorded as applied.');
  } finally {
    await ds.destroy();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
