import { filterRows, formatCell } from './ReportRowsView';

describe('ReportRowsView helpers', () => {
  const rows = [
    { id: 1, status: 'In Progress', groups: ['In Progress', 'Active', 'Delayed'], category: 'Steel' },
    { id: 2, status: 'Completed', groups: ['Completed'], category: 'steel' },
    { id: 3, status: 'Draft', groups: ['Draft'], category: 'Paint' },
  ];

  it('keeps every row without a filter or with All', () => {
    expect(filterRows(rows, { status: 'groups' }, {})).toHaveLength(3);
    expect(filterRows(rows, { status: 'groups' }, { status: 'All' })).toHaveLength(3);
  });

  it('matches a group list and plain values case-insensitively', () => {
    expect(filterRows(rows, { status: 'groups' }, { status: 'delayed' }).map((r) => r.id)).toEqual([1]);
    expect(filterRows(rows, { category: 'category' }, { category: 'STEEL' }).map((r) => r.id)).toEqual([1, 2]);
  });

  it('combines filters', () => {
    expect(
      filterRows(rows, { status: 'groups', category: 'category' }, { status: 'Completed', category: 'Steel' }).map((r) => r.id),
    ).toEqual([2]);
  });

  it('formats cells', () => {
    expect(formatCell(null)).toBe('—');
    expect(formatCell(1234567, 'money')).toBe('₹12,34,567');
    expect(formatCell(12.345, 'percent')).toBe('12.35%');
    expect(formatCell('2026-12-20T10:00:00Z', 'date')).toBe('2026-12-20');
  });
});
