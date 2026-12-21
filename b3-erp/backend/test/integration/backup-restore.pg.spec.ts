import 'reflect-metadata';
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';

/**
 * A backup is only as good as its restore. Migrates a fresh database, takes
 * a pg_dump in the custom format (what docs/deployment/backup-and-restore.md
 * prescribes), restores it into an empty database and compares. Catches DDL
 * that PostgreSQL cannot replay, such as an unquoted `format json` column.
 * Needs TENANT_TEST_DATABASE_URL and the pg_dump / pg_restore client tools.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const hasTools = (() => {
  try {
    execFileSync('pg_dump', ['--version'], { stdio: 'ignore' });
    execFileSync('pg_restore', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const describePg = baseUrl && hasTools ? describe : describe.skip;
const SRC = 'backup_restore_test_src';
const DST = 'backup_restore_test_dst';
const urlFor = (db: string) => {
  const u = new URL(baseUrl!);
  u.pathname = `/${db}`;
  return u.toString();
};

describePg('backup and restore', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let dir: string;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    for (const db of [SRC, DST]) {
      await admin.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${db}`);
    }
    dir = mkdtempSync(join(tmpdir(), 'pgdump-'));
  });

  afterAll(async () => {
    for (const db of [SRC, DST]) {
      await admin?.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
    }
    await admin?.destroy();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('a dump of the migrated schema restores without errors', async () => {
    const src = new DataSource({
      type: 'postgres',
      url: urlFor(SRC),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
    });
    await src.initialize();
    await src.runMigrations({ transaction: 'each' });
    await src.query(
      `INSERT INTO support_report_templates ("companyId", name, format) VALUES ('c1', 'Weekly', '["PDF","CSV"]')`,
    );
    await src.destroy();

    const file = join(dir, 'db.dump');
    execFileSync('pg_dump', ['--format=custom', '--no-owner', '--file', file, urlFor(SRC)]);
    // --exit-on-error: any statement PostgreSQL cannot replay fails the test.
    execFileSync('pg_restore', ['--no-owner', '--exit-on-error', '--dbname', urlFor(DST), file]);

    const count = (url: string) =>
      execFileSync('psql', [
        url,
        '-Atc',
        `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'`,
      ])
        .toString()
        .trim();
    expect(Number(count(urlFor(DST)))).toBeGreaterThan(300);
    expect(count(urlFor(DST))).toBe(count(urlFor(SRC)));

    const dst = new DataSource({
      type: 'postgres',
      url: urlFor(DST),
      migrationsTableName: MIGRATIONS_TABLE,
      migrations: [MIGRATIONS_GLOB],
    });
    await dst.initialize();
    try {
      expect(await dst.showMigrations()).toBe(false); // nothing pending after restore
      const [row] = await dst.query(
        `SELECT format FROM support_report_templates WHERE name = 'Weekly'`,
      );
      expect(row.format).toEqual(['PDF', 'CSV']);
    } finally {
      await dst.destroy();
    }
  });
});
