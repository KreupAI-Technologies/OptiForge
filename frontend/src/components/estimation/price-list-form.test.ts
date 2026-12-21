import { emptyPriceList, toFormValues, toPayload, validatePriceList } from './price-list-form';

describe('price-list-form', () => {
  it('requires a name and a valid date range', () => {
    const v = { ...emptyPriceList(), effectiveFrom: '2026-12-01', effectiveTo: '2026-11-01' };
    expect(Object.keys(validatePriceList(v)).sort()).toEqual(['effectiveTo', 'priceListName']);
  });

  it('needs a start date to be active', () => {
    expect(validatePriceList({ ...emptyPriceList(), priceListName: 'A', status: 'active' })).toHaveProperty('effectiveFrom');
  });

  it('round-trips a record and blanks become null', () => {
    const v = toFormValues({ priceListName: 'Dealers', currency: 'INR', status: 'weird' as any, effectiveFrom: '2026-01-01T00:00:00Z' });
    expect(v.status).toBe('draft');
    expect(v.effectiveFrom).toBe('2026-01-01');
    expect(toPayload(v)).toMatchObject({ priceListName: 'Dealers', description: null, effectiveTo: null });
  });
});
