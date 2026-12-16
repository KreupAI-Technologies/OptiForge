import { reportToCsv } from './report-export';

describe('reportToCsv', () => {
  it('writes KPIs, nested figures and each table of a report payload', () => {
    const csv = reportToCsv('Headcount', {
      totalEmployees: 12,
      demographics: { avgAge: 31 },
      byDepartment: [{ dept: 'Sales', count: 4 }],
    });
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Headcount');
    expect(lines).toContain('Total Employees,12');
    expect(lines).toContain('Demographics: Avg Age,31');
    expect(lines).toContain('By Department');
    expect(lines).toContain('Dept,Count');
    expect(lines).toContain('Sales,4');
  });

  it('writes a list of rows as one table and neutralises formulas', () => {
    const csv = reportToCsv('Orders', [{ id: 'SO-1', customer: '=HYPERLINK("x")' }]);
    expect(csv).toContain('Id,Customer');
    expect(csv).toContain(`SO-1,"'=HYPERLINK(""x"")"`);
  });
});
