import { saveRows, type CheckedRow, type Importer } from './import-rows';

const rows = (n: number): CheckedRow[] =>
  Array.from({ length: n }, (_, i) => ({ line: i + 2, record: { code: `C${i}` }, problems: [] }));

describe('saveRows', () => {
  it('waits and tries again when the server says there are too many requests', async () => {
    const create = jest
      .fn<Promise<unknown>, []>()
      .mockRejectedValueOnce(Object.assign(new Error('Too Many Requests'), { status: 429 }))
      .mockResolvedValue({});
    const wait = jest.fn().mockResolvedValue(undefined);
    const out = await saveRows({ noun: 'x', fields: [], create }, rows(2), () => {}, wait);
    expect(out.map((o) => o.error)).toEqual([undefined, undefined]);
    expect(create).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it('keeps going past a row the server refuses', async () => {
    const create = jest.fn().mockRejectedValueOnce(new Error('Code already exists')).mockResolvedValue({});
    const out = await saveRows({ noun: 'x', fields: [], create }, rows(2), () => {});
    expect(out.map((o) => o.error)).toEqual(['Code already exists', undefined]);
  });

  it('sends many at once where it can and puts each reason on its own row', async () => {
    const createMany = jest.fn<Promise<Map<number, string>>, [unknown[]]>(async (r) =>
      r.length === 50 ? new Map([[1, 'Duplicate']]) : new Map(),
    );
    const importer: Importer = { noun: 'x', fields: [], create: jest.fn(), createMany };
    const out = await saveRows(importer, rows(250), () => {});
    expect(createMany).toHaveBeenCalledTimes(2);
    expect(out.filter((o) => o.error).map((o) => o.row.line)).toEqual([203]);
  });
});
