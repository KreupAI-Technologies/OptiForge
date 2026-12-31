import {
  ExtraFields,
  ExtraFieldsSubscriber,
  extraFieldsOf,
  foldExtraFields,
} from '../../../../src/common/validation/extra-fields';

@ExtraFields('severity', 'estimatedCost')
class Stoppage {}
class Plain {}

describe('extra fields kept in the details column', () => {
  const subscriber = new ExtraFieldsSubscriber();
  const event = (entity: Record<string, unknown>, target: unknown = Stoppage) =>
    ({ entity, metadata: { target } }) as any;

  it('knows the fields an entity names', () => {
    expect([...extraFieldsOf(Stoppage)]).toEqual(['severity', 'estimatedCost']);
    expect(extraFieldsOf(Plain).size).toBe(0);
  });

  it('shows the kept fields on a loaded record', () => {
    const row: Record<string, unknown> = { id: '1', details: { severity: 'high', other: 1 } };
    subscriber.afterLoad(row, { metadata: { target: Stoppage } });
    expect(row).toMatchObject({ severity: 'high' });
    expect(row.other).toBeUndefined();
  });

  it('keeps the fields an edit does not send', () => {
    const row: Record<string, unknown> = {
      severity: 'high',
      estimatedCost: 10,
      details: { estimatedCost: 25 },
    };
    subscriber.beforeUpdate(event(row));
    expect(row.details).toEqual({ severity: 'high', estimatedCost: 25 });
  });

  it('leaves an entity without extra fields alone', () => {
    const row: Record<string, unknown> = { severity: 'high' };
    subscriber.beforeInsert(event(row, Plain));
    expect(row.details).toBeUndefined();
  });

  it('folds them for a service that saves a plain body', () => {
    expect(foldExtraFields(Stoppage, { name: 'A', severity: 'low', details: { x: 1 } })).toEqual({
      name: 'A',
      details: { x: 1, severity: 'low' },
    });
    const body = { name: 'A' };
    expect(foldExtraFields(Stoppage, body)).toBe(body);
  });
});
