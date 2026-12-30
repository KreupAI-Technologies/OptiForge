import { fromUom, toUom } from './UOMMaster';

const unit = {
  uomCode: ' KG ',
  uomName: 'Kilogram',
  status: 'inactive' as const,
  uomType: 'weight' as const,
  baseUnit: true,
  description: 'By weight',
  symbol: 'kg',
  precision: 3,
  rounding: 'round_up' as const,
  conversionRules: { allowFractional: true, minValue: 0, maxValue: 500 },
  displaySettings: { showSymbol: false, symbolPosition: 'before' as const, decimalPlaces: 2 },
  usage: { purchasing: true, sales: false, inventory: true, manufacturing: false },
};

it('gives back every field of the unit form after a save', () => {
  const saved = { id: 'u1', ...fromUom(unit), itemCount: 4, conversionCount: 1 };
  expect(toUom(saved)).toMatchObject({ ...unit, uomCode: 'KG', statistics: { itemCount: 4, conversionCount: 1 } });
});

it('shows a unit that has no details yet', () => {
  expect(toUom({ id: 'u2', code: 'NOS', name: 'Numbers' })).toMatchObject({ uomType: 'other', status: 'active', precision: 0 });
});
