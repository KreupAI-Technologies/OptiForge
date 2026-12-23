import { execFileSync } from 'child_process';
import { DataSource } from 'typeorm';

/**
 * Creates `schema` empty in the test database, with the tables of
 * prisma/schema.prisma, and returns the URL that points Prisma at it.
 *
 * Prisma only prints the SQL here (`migrate diff` connects to nothing); the
 * test runs it itself, inside a schema of its own. Prisma's own schema-writing
 * commands stay banned everywhere, tests included (guard:no-db-push).
 */
export async function createPrismaTestSchema(baseUrl: string, schema: string): Promise<string> {
  if (!/^[a-z_][a-z0-9_]*$/.test(schema) || schema === 'public') {
    throw new Error(`"${schema}" is not a usable test schema name`);
  }
  const sql = execFileSync(
    'npx',
    [
      'prisma',
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema-datamodel',
      'prisma/schema.prisma',
      '--script',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const db = await new DataSource({ type: 'postgres', url: baseUrl }).initialize();
  // One connection, so the search path holds for the script.
  const session = db.createQueryRunner();
  try {
    await session.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await session.query(`CREATE SCHEMA ${schema}`);
    await session.query(`SET search_path TO ${schema}`);
    await session.query(sql);
  } finally {
    await session.release();
    await db.destroy();
  }
  return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}schema=${schema}`;
}
