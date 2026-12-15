/**
 * CI guard: run every migration on the (empty) database configured by
 * DATABASE_URL / DB_*, then fail if the entities still differ from the
 * resulting schema. This catches an entity change that has no migration.
 * Then check the Prisma models against the same schema (Prisma shares the
 * database but does not migrate it; see docs/database-migrations.md).
 *
 *   npm run migration:check
 */
import { prismaColumnProblems } from './prisma-columns';
import { connect, schemaDiff } from './schema-diff';

(async () => {
  const ds = connect();
  await ds.initialize();
  const ran = await ds.runMigrations({ transaction: 'each' });
  console.log(`Ran ${ran.length} migration(s).`);
  const diff = await schemaDiff(ds);
  const prisma = await prismaColumnProblems(ds);
  await ds.destroy();
  if (diff.length) {
    console.error(
      `Entities and migrations disagree. ${diff.length} statement(s) missing from migrations:`,
    );
    for (const q of diff.slice(0, 50)) console.error(`  ${q}`);
    console.error('Add a migration: npm run migration:generate -- src/database/migrations/<Name>');
    process.exit(1);
  }
  console.log('Schema matches the entities.');
  if (prisma.length) {
    console.error(`Prisma schema and database disagree (${prisma.length}):`);
    for (const p of prisma.slice(0, 50)) console.error(`  ${p}`);
    console.error('Fix prisma/schema.prisma (@map, @db.*) or add a migration for the table.');
    process.exit(1);
  }
  console.log('Prisma models match the database.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
