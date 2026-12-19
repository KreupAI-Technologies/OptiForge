import { compact, criterionLabel, growthText } from './segment-format';

describe('segment format', () => {
  it('labels rules and passes free text through', () => {
    expect(criterionLabel({ field: 'total_spent', operator: 'greater_than', value: '100000' })).toBe('Total spent > 100000');
    expect(criterionLabel('High value')).toBe('High value');
  });
  it('shows a dash for unknown figures', () => {
    expect(compact(null)).toBe('—');
    expect(growthText(null)).toBe('—');
    expect(growthText(12.34)).toBe('+12.3%');
  });
});
