import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { BOMType } from '../../../src/modules/production/entities/bom.entity';
import { WarehouseType } from '../../../src/modules/inventory/entities/warehouse.entity';
import { OptionListSeederService } from '../../../src/modules/common-masters/option-lists/option-list-seeder.service';
import { OptionListsService } from '../../../src/modules/common-masters/option-lists/option-lists.service';
import { STANDARD_LISTS } from '../../../src/modules/common-masters/option-lists/standard-lists';

const value = (v: string, isActive = true) => ({ value: v, label: v, isActive });
const list = (over = {}) => ({
  key: 'k',
  name: 'K',
  module: 'M',
  locked: false,
  source: null,
  defaultValue: null as string | null,
  values: [value('a'), value('b')],
  ...over,
});

function service(rows: ReturnType<typeof list>[], terms: any[] = [], units: any = {}) {
  const lists = { find: jest.fn(async () => rows), save: jest.fn(async (x: any) => x) };
  const paymentTerms = {
    find: jest.fn(async ({ where }: any) =>
      where.isDefault ? terms.filter((t) => t.isDefault) : terms,
    ),
    findOne: jest.fn(async ({ where }: any) =>
      terms.find((t) => (where.isDefault ? t.isDefault : t.name === where.name)),
    ),
    save: jest.fn(async (x: any) => {
      for (const t of [x].flat()) Object.assign(terms.find((r) => r.name === t.name) ?? {}, t);
      return x;
    }),
  };
  const none = {} as any;
  const standardUnits = { find: async () => units.standard ?? [] } as any;
  const prisma = { uom: { findMany: async () => units.own ?? [] } } as any;
  const seeder = { seedCompany: jest.fn(async () => undefined) };
  return {
    lists,
    seeder,
    api: new OptionListsService(
      lists as any,
      none,
      standardUnits,
      paymentTerms as any,
      none,
      prisma,
      seeder as any,
    ),
  };
}

describe('OptionListsService', () => {
  it('offers the BOM types that a BOM can have', () => {
    const types = STANDARD_LISTS.find((l) => l.key === 'bom_type')?.values.map(([v]) => v);
    expect(types?.sort()).toEqual(Object.values(BOMType).sort());
  });

  it('offers the warehouse types that a warehouse can have', () => {
    const types = STANDARD_LISTS.find((l) => l.key === 'inventory_warehouse_type')?.values;
    expect(types?.map(([v]) => v).sort()).toEqual(Object.values(WarehouseType).sort());
  });

  it('stores new values, their order and the default', async () => {
    const { api } = service([list()]);
    const saved = await api.update('k', { values: [value('b'), value('c')], defaultValue: 'c' });
    expect(saved.values.map((v) => v.value)).toEqual(['b', 'c']);
    expect(saved.defaultValue).toBe('c');
  });

  it('drops a default that is no longer offered, and refuses to set such a one', async () => {
    const { api } = service([list({ defaultValue: 'a' })]);
    expect(
      (await api.update('k', { values: [value('a', false), value('b')] })).defaultValue,
    ).toBeNull();
    await expect(api.update('k', { defaultValue: 'a' })).rejects.toThrow('must be one of');
  });

  it('refuses duplicates, an empty list, and other codes in a list the program relies on', async () => {
    const { api } = service([list({ locked: true })]);
    await expect(api.update('k', { values: [value('a'), value('a')] })).rejects.toThrow('twice');
    await expect(
      api.update('k', { values: [value('a', false), value('b', false)] }),
    ).rejects.toThrow('at least one');
    await expect(api.update('k', { values: [value('a')] })).rejects.toThrow('relies on');
    const renamed = [{ ...value('b'), label: 'Second' }, value('a', false)];
    expect((await api.update('k', { values: renamed })).values).toEqual(renamed);
  });

  it('asks which company when an administrator sees several', async () => {
    const { api } = service([list(), list()]);
    await expect(api.update('k', { defaultValue: 'a' })).rejects.toThrow('Choose the company');
    expect(await api.findAll()).toHaveLength(1);
  });

  it('takes payment terms and their default from the terms master, and sets it there', async () => {
    const terms = [
      { name: 'Net 30', isDefault: true },
      { name: 'Advance', isDefault: false },
    ];
    const { api } = service([list({ source: 'payment_terms', values: [] })], terms);
    const [seen] = await api.findAll();
    expect(seen).toMatchObject({ defaultValue: 'Net 30' });
    expect(seen.values.map((v) => v.value)).toEqual(['Net 30', 'Advance']);
    await api.update('k', { defaultValue: 'Advance' });
    expect(terms.map((t) => t.isDefault)).toEqual([false, true]);
    await expect(api.update('k', { values: [value('x')] })).rejects.toThrow('own master');
  });

  it('offers the units of the unit master over the standard ones', async () => {
    const { api } = service([list({ source: 'units', values: [] })], [], {
      standard: [
        { uomCode: 'KG', uomName: 'Kilogram' },
        { uomCode: 'BOX', uomName: 'Box' },
      ],
      own: [
        { code: 'KG', name: 'Kilo', isActive: true },
        { code: 'BOX', name: 'Box', isActive: false },
        { code: 'CAN', name: 'Can', isActive: true },
      ],
    });
    const [units] = await api.findAll();
    expect(units.values.map((v) => v.label)).toEqual(['Can (CAN)', 'Kilo (KG)']);
  });

  it('adds missing standard lists on the first read of a company, once', async () => {
    const { api, seeder } = service([list()]);
    const context = { companyId: 'c1', isSystemAdmin: false, username: 'u' };
    await TenantContext.run(context, () => api.findAll());
    await TenantContext.run(context, () => api.findAll());
    expect(seeder.seedCompany).toHaveBeenCalledTimes(1);
  });
});

describe('OptionListSeederService', () => {
  it('creates what is missing and only adds new codes to a list the program relies on', async () => {
    const locked = STANDARD_LISTS.find((l) => l.locked && l.values.length > 1)!;
    const open = STANDARD_LISTS.find((l) => !l.locked && l.values.length > 1)!;
    const own = [
      list({
        key: locked.key,
        locked: true,
        values: [{ ...value(locked.values[1][0]), label: 'Mine' }],
      }),
      list({ key: open.key, values: [value('Mine')] }),
    ];
    const save = jest.fn();
    const repo = { find: async () => own, create: (x: any) => x, save };
    await new OptionListSeederService(repo as any).seedCompany();

    const saved: any[] = save.mock.calls[0][0];
    expect(saved).toHaveLength(STANDARD_LISTS.length - 1);
    expect(saved.find((l) => l.key === open.key)).toBeUndefined();
    const updated = saved.find((l) => l.key === locked.key);
    expect(updated.values[0].label).toBe('Mine');
    expect(updated.values).toHaveLength(locked.values.length);
  });

  it('offers every standard default', () => {
    const wrong = STANDARD_LISTS.filter(
      (l) => l.defaultValue && !l.source && !l.values.some(([v]) => v === l.defaultValue),
    );
    expect(wrong.map((l) => l.key)).toEqual([]);
  });
});
