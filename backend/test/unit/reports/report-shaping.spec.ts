import { filterRows, totalRows } from '../../../src/modules/reports/services/report-shaping';

const rows = [
  { region: 'North', status: 'Open', amount: '100', date: '2026-01-05' },
  { region: 'North', status: 'Closed', amount: 50, date: '2026-02-05' },
  { region: 'South', status: 'Open', amount: 9, date: '2026-03-05' },
  { region: 'South', status: 'Open', amount: null, date: null },
];
const amounts = (field: string, operator: string, value: string) =>
  filterRows(rows, [{ field, operator, value }]).map((r) => r.amount);

describe('saved report filters', () => {
  it.each([
    ['region', 'equals', 'north', ['100', 50]],
    ['region', 'not_equals', 'North', [9, null]],
    ['status', 'contains', 'los', [50]],
    ['amount', 'greater_than', '9', ['100', 50]],
    ['amount', 'less_than', '100', [50, 9]],
    ['amount', 'between', '9, 50', [50, 9]],
    ['date', 'between', '2026-01-01,2026-02-28', ['100', 50]],
    ['status', 'in', 'Closed, Held', [50]],
    ['status', 'not_in', 'Open', [50]],
  ])('%s %s %s', (field, operator, value, expected) => {
    expect(amounts(field, operator, value)).toEqual(expected);
  });

  it('needs every filter to hold and skips unfinished ones', () => {
    const kept = filterRows(rows, [
      { field: 'region', operator: 'equals', value: 'South' },
      { field: 'amount', operator: 'greater_than', value: '1' },
      { field: '', operator: 'equals', value: 'x' },
      { field: 'status', operator: 'equals', value: '' },
    ]);
    expect(kept).toEqual([rows[2]]);
  });
});

describe('saved report totals', () => {
  it('groups by the columns without a total', () => {
    expect(
      totalRows(rows, [
        { field: 'region' },
        { field: 'amount', aggregation: 'sum' },
        { field: 'status', aggregation: 'count' },
        { field: 'date', visible: false },
      ]),
    ).toEqual([
      { region: 'North', amount: 150, status: 2 },
      { region: 'South', amount: 9, status: 2 },
    ]);
  });

  it('averages, and finds the lowest and highest', () => {
    const of = (aggregation: string) =>
      totalRows(rows, [{ field: 'amount', aggregation }])[0].amount;
    expect([of('avg'), of('min'), of('max')]).toEqual([53, 9, 100]);
  });

  it('leaves the rows alone without totals', () => {
    expect(totalRows(rows, [{ field: 'region', aggregation: 'none' }])).toBe(rows);
  });
});
