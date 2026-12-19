import {
  encashableDays,
  encashmentAmount,
  encashmentDivisor,
  financialYearOf,
  perDayRate,
} from '../../../src/modules/hr/leave/encashment-calc';

describe('leave encashment arithmetic', () => {
  it('names the April-March financial year', () => {
    expect(financialYearOf(new Date(2026, 11, 19))).toBe('2026-27');
    expect(financialYearOf(new Date(2027, 2, 31))).toBe('2026-27');
    expect(financialYearOf(new Date(2027, 3, 1))).toBe('2027-28');
    expect(financialYearOf(new Date(2099, 5, 1))).toBe('2099-00');
  });

  it('prices a day from monthly basic', () => {
    expect(perDayRate(26000, 26)).toBe(1000);
    expect(perDayRate(30000, 26)).toBe(1153.85);
    expect(perDayRate(0, 26)).toBe(0);
    expect(encashmentDivisor(undefined)).toBe(26);
    expect(encashmentDivisor('30')).toBe(30);
    expect(encashmentDivisor('x')).toBe(26);
    expect(encashmentAmount(7, 1153.85)).toBe(8076.95);
  });

  it('caps encashable days by free balance and the leave type limit', () => {
    expect(encashableDays({ available: 15, pending: 3, maxEncashmentDays: 10 })).toBe(10);
    expect(encashableDays({ available: 15, pending: 8, maxEncashmentDays: 10 })).toBe(7);
    expect(encashableDays({ available: 15, pending: 3, maxEncashmentDays: 0 })).toBe(12);
    expect(encashableDays({ available: 2, pending: 5, maxEncashmentDays: null })).toBe(0);
  });
});
