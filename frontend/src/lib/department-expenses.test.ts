import { bucketOf, departmentExpenses, inPeriod } from './department-expenses';

describe('department expenses', () => {
  it('uses a financial year that starts in April', () => {
    expect(inPeriod('2026-04-01', 2026, 'q1')).toBe(true);
    expect(inPeriod('2027-03-31', 2026, 'q4')).toBe(true);
    expect(inPeriod('2027-03-31', 2026, 'q1')).toBe(false);
    expect(inPeriod('2026-03-31', 2026, 'all')).toBe(false);
    expect(inPeriod('', 2026, 'all')).toBe(false);
  });

  it('sorts a category into its column', () => {
    expect(bucketOf('Hotel stay')).toBe('accommodation');
    expect(bucketOf('Local travel')).toBe('travel');
    expect(bucketOf(null)).toBe('other');
  });

  it('adds up approved claims and leaves out advances and rejected ones', () => {
    const [d, ...rest] = departmentExpenses(
      [
        { department: 'Sales', category: 'Travel', amount: '100', employeeName: 'Asha', status: 'Approved' },
        { department: 'Sales', category: 'Meals', amount: 40, employeeName: 'Ravi', status: 'Paid' },
        { department: 'Sales', category: 'Travel', amount: 900, employeeName: 'Ravi', status: 'Rejected' },
        { department: 'Sales', kind: 'advance', amount: 900, status: 'Paid' },
      ],
      [{ department: { name: 'Sales' } }, { department: { name: 'Sales' } }, { department: { name: 'Sales' }, status: 'Exited' }]
    );
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ totalExpenses: 140, travelExpenses: 100, mealsExpenses: 40, headCount: 2, avgPerEmployee: 70, topSpender: 'Asha', topSpenderAmount: 100 });
  });
});
