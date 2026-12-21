import {
  nextProjectNumber,
  normalisePrefix,
} from '../../../src/modules/project-management/services/project-number';

describe('project numbers', () => {
  it('starts at 0001 and follows the last number with the same prefix', () => {
    expect(nextProjectNumber('PRJ', 2026)).toBe('PRJ-2026-0001');
    expect(nextProjectNumber('PRJ', 2026, 'PRJ-2026-0041')).toBe('PRJ-2026-0042');
    expect(nextProjectNumber('ACME', 2026, 'ACME-2026-9999')).toBe('ACME-2026-10000');
  });

  it('ignores a last number from another prefix or year', () => {
    expect(nextProjectNumber('KIT', 2026, 'PRJ-2026-0041')).toBe('KIT-2026-0001');
    expect(nextProjectNumber('PRJ', 2027, 'PRJ-2026-0041')).toBe('PRJ-2027-0001');
  });

  it('accepts 1-10 letters or digits, upper-cased', () => {
    expect(normalisePrefix(' kit ')).toEqual({ prefix: 'KIT' });
    expect(normalisePrefix('A-B').problem).toBeTruthy();
    expect(normalisePrefix('').problem).toBeTruthy();
    expect(normalisePrefix('ABCDEFGHIJK').problem).toBeTruthy();
  });
});
