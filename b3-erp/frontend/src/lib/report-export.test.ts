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

  it('keeps breakdowns nested two levels deep', () => {
    const csv = reportToCsv('GDPR', { dataSubjectRequests: { total: 3, byStatus: { pending: 2, completed: 1 }, byType: { access: 3 } } });
    const lines = csv.split('\n');
    expect(lines).toContain('Data Subject Requests: Total,3');
    expect(lines).toContain('Data Subject Requests: By Status: Pending,2');
    expect(lines).toContain('Data Subject Requests: By Status: Completed,1');
    expect(lines).toContain('Data Subject Requests: By Type: Access,3');
  });

  it('writes a list of rows as one table and neutralises formulas', () => {
    const csv = reportToCsv('Orders', [{ id: 'SO-1', customer: '=HYPERLINK("x")' }]);
    expect(csv).toContain('Id,Customer');
    expect(csv).toContain(`SO-1,"'=HYPERLINK(""x"")"`);
  });
});
