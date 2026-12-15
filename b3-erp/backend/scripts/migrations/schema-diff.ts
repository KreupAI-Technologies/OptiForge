import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../../src/database/data-source';

/** The SQL TypeORM would run to make the database match the entities. */
export async function schemaDiff(ds: DataSource): Promise<string[]> {
  const log = await ds.driver.createSchemaBuilder().log();
  return log.upQueries.map((q) => q.query);
}

export function connect(): DataSource {
  return new DataSource(databaseOptions());
}
