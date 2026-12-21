import 'reflect-metadata';
import { Prisma } from '@prisma/client';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../../src/database/data-source';

/**
 * Columns of tables shared with Prisma that only the Prisma models use. They
 * are created by migrations (PrismaOwnedSchema) and TypeORM, which doesn't
 * know them, would drop them; that is not drift.
 */
export function prismaOwnedColumns(): Set<string> {
  const owned = new Set<string>();
  for (const model of Prisma.dmmf.datamodel.models) {
    const table = model.dbName ?? model.name;
    for (const field of model.fields) {
      if (field.kind !== 'object') {
        owned.add(`${table}.${field.dbName ?? field.name}`);
      }
    }
  }
  return owned;
}

const DROP_COLUMN = /^ALTER TABLE "([^"]+)" DROP COLUMN "([^"]+)"$/;

/** The SQL TypeORM would run to make the database match the entities. */
export async function schemaDiff(ds: DataSource): Promise<string[]> {
  const log = await ds.driver.createSchemaBuilder().log();
  const owned = prismaOwnedColumns();
  return log.upQueries
    .map((q) => q.query)
    .filter((q) => {
      const m = DROP_COLUMN.exec(q);
      return !(m && owned.has(`${m[1]}.${m[2]}`));
    });
}

export function connect(): DataSource {
  return new DataSource(databaseOptions());
}
