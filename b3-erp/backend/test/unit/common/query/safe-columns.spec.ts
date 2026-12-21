import * as fs from 'fs';
import * as path from 'path';
import { BadRequestException } from '@nestjs/common';
import { orderByColumn, whereColumnsEqual } from '../../../../src/common/query/safe-columns';

function fakeQb(columns: string[]) {
  const calls: { orderBy?: [string, string]; where: Array<[string, Record<string, unknown>]> } = {
    where: [],
  };
  const qb: any = {
    alias: 'e',
    expressionMap: {
      mainAlias: {
        metadata: {
          findColumnWithPropertyPath: (p: string) =>
            columns.includes(p) ? { propertyPath: p } : undefined,
        },
      },
    },
    orderBy: (s: string, d: string) => ((calls.orderBy = [s, d]), qb),
    andWhere: (s: string, p: Record<string, unknown>) => (calls.where.push([s, p]), qb),
  };
  return { qb, calls };
}

describe('safe column helpers', () => {
  it('sorts by a real column, defaulting the direction', () => {
    const { qb, calls } = fakeQb(['name', 'createdAt']);
    orderByColumn(qb, 'name', 'asc', 'createdAt');
    expect(calls.orderBy).toEqual(['e.name', 'ASC']);
    orderByColumn(qb, undefined, 'nonsense', 'createdAt');
    expect(calls.orderBy).toEqual(['e.createdAt', 'DESC']);
  });

  it('refuses a sort key that is not a column', () => {
    const { qb } = fakeQb(['name']);
    expect(() => orderByColumn(qb, 'name, (select 1)', 'ASC', 'name')).toThrow(BadRequestException);
    expect(() => orderByColumn(qb, 'secret', 'ASC', 'name')).toThrow(BadRequestException);
  });

  it('filters only on columns, with generated parameter names', () => {
    const { qb, calls } = fakeQb(['employeeId', 'status']);
    whereColumnsEqual(qb, {
      employeeId: 'E1',
      status: '',
      'id = id OR 1': '1',
      page: '2',
    });
    expect(calls.where).toEqual([['e.employeeId = :filter_0', { filter_0: 'E1' }]]);
  });
});

/** No request value is spliced into query-builder SQL text. */
describe('query builder SQL text ratchet', () => {
  const SRC = path.join(__dirname, '../../../../src');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return files(p);
      return /\.ts$/.test(e.name) && !/\.spec\.ts$/.test(e.name) ? [p] : [];
    });
  const SPLICE =
    /\.(andWhere|where|orWhere|orderBy|addOrderBy|groupBy|addGroupBy|having|andHaving)\(\s*`[^`]*\$\{(?!\s*(alias|qb\.alias|[a-zA-Z]+\.alias)\s*\})/;
  /** Reviewed: interpolation of code constants, not request values. */
  const ALLOWED: Record<string, string> = {
    'common/query/safe-columns.ts': 'alias + metadata property path + generated parameter name',
  };

  it('finds no unreviewed interpolation', () => {
    const offenders = files(SRC)
      .filter((f) => SPLICE.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f).split(path.sep).join('/'))
      .filter((f) => !(f in ALLOWED));
    expect(offenders).toEqual([]);
  });
});
