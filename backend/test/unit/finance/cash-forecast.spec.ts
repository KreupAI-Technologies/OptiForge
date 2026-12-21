import {
  buildCashForecast,
  expectedDay,
  forecastPeriods,
} from '../../../src/modules/finance/services/cash-forecast';

const base = {
  horizonDays: 28,
  bucket: 'week' as const,
  collectionEfficiency: 100,
  collectionDelayDays: 0,
  paymentDelayDays: 0,
};

describe('forecastPeriods', () => {
  it('cuts weeks from today up to the horizon', () => {
    const p = forecastPeriods('2026-12-20', 10, 'week');
    expect(p.map((x) => [x.start, x.end])).toEqual([
      ['2026-12-20', '2026-12-26'],
      ['2026-12-27', '2026-12-29'],
    ]);
  });

  it('cuts calendar months, naming whole ones by month', () => {
    const p = forecastPeriods('2026-12-20', 60, 'month');
    expect(p.map((x) => [x.start, x.end, x.label])).toEqual([
      ['2026-12-20', '2026-12-31', '20 Dec - 31 Dec'],
      ['2027-01-01', '2027-01-31', 'Jan 2027'],
      ['2027-02-01', '2027-02-17', '01 Feb - 17 Feb'],
    ]);
  });
});

it('never expects money before today', () => {
  expect(expectedDay('2026-11-01', 0, '2026-12-20')).toBe('2026-12-20');
  expect(expectedDay('2026-12-25', 10, '2026-12-20')).toBe('2027-01-04');
});

describe('buildCashForecast', () => {
  const receivables = [
    { documentNumber: 'INV-1', partyName: 'A', dueDate: '2026-12-01', amount: 1000 }, // overdue -> week 1
    { documentNumber: 'INV-2', partyName: 'B', dueDate: '2026-12-30', amount: 500 }, // week 2
    { documentNumber: 'INV-3', partyName: 'C', dueDate: '2027-03-01', amount: 700 }, // after horizon
  ];
  const payables = [
    { documentNumber: 'BILL-1', partyName: 'S', dueDate: '2026-12-28', amount: 2000 },
  ]; // week 2

  it('rolls the balance forward period by period', () => {
    const f = buildCashForecast({
      today: '2026-12-20',
      openingBalance: 300,
      receivables,
      payables,
      otherPaymentsPerDay: 10,
      assumptions: base,
    });
    expect(
      f.periods.map((p) => [p.receipts, p.supplierPayments, p.otherPayments, p.closingBalance]),
    ).toEqual([
      [1000, 0, 70, 1230],
      [500, 2000, 70, -340],
      [0, 0, 70, -410],
      [0, 0, 70, -480],
    ]);
    expect(f.periods[1].status).toBe('critical');
    expect(f.firstShortfall).toEqual({ period: f.periods[1].label, amount: -340 });
    expect(f.totals.receivablesAfterHorizon).toBe(700);
    expect(f.expectedReceipts.map((r) => r.documentNumber)).toEqual(['INV-1', 'INV-2']);
  });

  it('applies collection efficiency and delays', () => {
    const f = buildCashForecast({
      today: '2026-12-20',
      openingBalance: 0,
      receivables,
      payables,
      otherPaymentsPerDay: 0,
      assumptions: {
        ...base,
        collectionEfficiency: 50,
        collectionDelayDays: 7,
        paymentDelayDays: 14,
      },
    });
    // INV-1 due 1 Dec + 7 days is still past: expected today (week 1); INV-2 -> 6 Jan (week 3); bill -> 11 Jan (week 4)
    expect(f.periods.map((p) => [p.receipts, p.supplierPayments])).toEqual([
      [500, 0],
      [0, 0],
      [250, 0],
      [0, 2000],
    ]);
    expect(f.totals.uncollectedReceivables).toBe(1100);
  });
});
