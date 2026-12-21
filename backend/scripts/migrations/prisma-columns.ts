/**
 * Checks the Prisma schema against a database built from the TypeORM
 * migrations: every Prisma model needs its table, every scalar field a column
 * of a type Prisma can read and write, and no NOT NULL column without a
 * default may be missing from the model (Prisma could not insert a row), and
 * a field Prisma requires must not sit on a nullable column (it could not read one).
 *
 * Used by `npm run migration:check`; returns one line per problem.
 */
import { Prisma } from '@prisma/client';
import { DataSource } from 'typeorm';

const COMPATIBLE: Record<string, string[]> = {
  String: ['text', 'character varying', 'character', 'uuid'],
  Int: ['integer', 'smallint'],
  BigInt: ['bigint'],
  Float: ['double precision', 'real', 'numeric'],
  Decimal: ['numeric'],
  Boolean: ['boolean'],
  DateTime: ['timestamp without time zone', 'timestamp with time zone', 'date'],
  Json: ['json', 'jsonb'],
  Bytes: ['bytea'],
};

interface Col {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: 'YES' | 'NO';
  column_default: string | null;
  is_identity: 'YES' | 'NO';
}

export async function prismaColumnProblems(ds: DataSource): Promise<string[]> {
  const rows: Col[] = await ds.query(
    `SELECT table_name, column_name, data_type, is_nullable, column_default, is_identity
       FROM information_schema.columns WHERE table_schema = current_schema()`,
  );
  const tables = new Map<string, Map<string, Col>>();
  for (const r of rows) {
    if (!tables.has(r.table_name)) tables.set(r.table_name, new Map());
    tables.get(r.table_name)!.set(r.column_name, r);
  }
  const problems: string[] = [];
  for (const m of Prisma.dmmf.datamodel.models) {
    const table = m.dbName ?? m.name;
    const cols = tables.get(table);
    if (!cols) {
      problems.push(`${m.name}: table "${table}" does not exist`);
      continue;
    }
    const mapped = new Set<string>();
    for (const f of m.fields) {
      if (f.kind === 'object' || f.kind === 'unsupported') continue;
      const name = f.dbName ?? f.name;
      mapped.add(name);
      const col = cols.get(name);
      if (!col) {
        problems.push(`${m.name}.${f.name}: column "${table}.${name}" does not exist`);
        continue;
      }
      const native = (f.nativeType as [string, unknown] | null | undefined)?.[0];
      let ok: boolean;
      if (f.kind === 'enum')
        ok = ['USER-DEFINED', 'text', 'character varying'].includes(col.data_type);
      else if (f.isList) ok = col.data_type === 'ARRAY';
      else if (f.type === 'DateTime' && native === 'Time') ok = col.data_type.startsWith('time ');
      else ok = (COMPATIBLE[f.type] ?? []).includes(col.data_type);
      if (!ok) {
        problems.push(
          `${m.name}.${f.name}: ${f.type}${f.isList ? '[]' : ''} on "${table}.${name}" (${col.data_type})`,
        );
      }
      // A required field over a nullable column: Prisma throws on any row
      // where it is null (rows written by TypeORM or SQL leave it out).
      if (f.isRequired && !f.isList && col.is_nullable === 'YES') {
        problems.push(
          `${m.name}.${f.name}: required in Prisma but "${table}.${name}" allows NULL (make it optional, or NOT NULL by migration)`,
        );
      }
    }
    for (const [name, col] of cols) {
      if (
        !mapped.has(name) &&
        col.is_nullable === 'NO' &&
        col.column_default === null &&
        col.is_identity === 'NO'
      ) {
        problems.push(
          `${m.name}: required column "${table}.${name}" is not in the model, so Prisma cannot insert`,
        );
      }
    }
  }
  return problems;
}
