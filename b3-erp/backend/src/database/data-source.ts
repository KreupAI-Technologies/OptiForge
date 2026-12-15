import 'reflect-metadata';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';

dotenv.config();

/** Where every schema migration lives. The app, the CLI and CI all use this. */
export const MIGRATIONS_GLOB = path.join(__dirname, 'migrations', '*.{ts,js}');
export const ENTITIES_GLOB = path.join(__dirname, '..', '**', '*.entity.{ts,js}');
export const MIGRATIONS_TABLE = 'typeorm_migrations';

/**
 * Connection options shared by the app (app.module) and the migration
 * tooling, so both see the same database the same way: DATABASE_URL when set,
 * otherwise the DB_* variables. Never synchronizes.
 */
export function databaseOptions(env: NodeJS.ProcessEnv = process.env): DataSourceOptions {
  const common = {
    type: 'postgres' as const,
    entities: [ENTITIES_GLOB],
    migrations: [MIGRATIONS_GLOB],
    migrationsTableName: MIGRATIONS_TABLE,
    synchronize: false,
    logging: env.DB_LOGGING === 'true',
  };
  if (env.DATABASE_URL) {
    return {
      ...common,
      url: env.DATABASE_URL,
      ssl: env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
    };
  }
  return {
    ...common,
    host: env.DB_HOST || 'localhost',
    port: parseInt(env.DB_PORT || '5432', 10),
    username: env.DB_USERNAME || 'postgres',
    password: env.DB_PASSWORD || 'postgres',
    database: env.DB_DATABASE || 'manufacturing_erp',
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  };
}

/** Used by the TypeORM CLI: `typeorm -d src/database/data-source.ts ...`. */
export const AppDataSource = new DataSource(databaseOptions());
