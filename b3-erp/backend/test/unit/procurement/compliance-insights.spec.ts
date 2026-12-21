import {
  recordSummary,
  vendorRequirements,
  violations,
} from '../../../src/modules/procurement/services/compliance-insights';

const today = new Date('2026-12-19T00:00:00Z');

describe('compliance insights', () => {
  it('checks vendor master details', () => {
    const r = vendorRequirements([
      {
        id: 'a',
        name: 'A',
        gstNumber: '32AAA',
        panNumber: 'AAAPA',
        bankAccountNumber: '1',
        ifscCode: 'SBIN0',
        isApproved: true,
        isISO9001Certified: true,
      },
      { id: 'b', name: 'B', gstNumber: ' ', panNumber: 'BBB', bankAccountNumber: '2' },
    ]);
    const byId = Object.fromEntries(r.map((x) => [x.id, x]));
    expect(byId.gstin).toMatchObject({ met: 1, total: 2, status: 'at-risk', missing: ['B'] });
    expect(byId.pan).toMatchObject({ met: 2, status: 'compliant' });
    expect(byId.bank).toMatchObject({ met: 1 });
    expect(vendorRequirements([])[0].status).toBe('pending');
  });

  it('summarises records: overdue, due in 30 days and the next due', () => {
    const s = recordSummary(
      [
        { id: '1', requirement: 'Insurance', status: 'pending', dueDate: '2026-12-01' },
        { id: '2', requirement: 'Code of conduct', status: 'in-progress', dueDate: '2026-12-29' },
        { id: '3', requirement: 'Audit', status: 'pending', dueDate: '2027-03-01' },
        { id: '4', requirement: 'Done', status: 'compliant', dueDate: '2026-11-01' },
      ],
      today,
    );
    expect(s).toEqual({
      total: 4,
      compliant: 1,
      open: 3,
      overdue: 1,
      dueIn30: 1,
      nextDue: { requirement: 'Code of conduct', dueDate: '2026-12-29', daysLeft: 10 },
    });
  });

  it('lists violations from records and the latest evaluation per vendor', () => {
    const v = violations(
      [
        {
          id: 'r1',
          supplierId: 'a',
          requirement: 'Insurance',
          status: 'non-compliant',
          updatedAt: '2026-12-10',
        },
        {
          id: 'r2',
          requirement: 'Audit',
          status: 'pending',
          dueDate: '2026-12-01',
          updatedAt: '2026-11-01',
        },
        { id: 'r3', requirement: 'Fine', status: 'pending', dueDate: '2027-01-01' },
      ],
      [
        {
          id: 'e1',
          vendorId: 'a',
          vendorName: 'A',
          evaluationDate: '2026-01-01',
          regulatoryViolations: 5,
        },
        {
          id: 'e2',
          vendorId: 'a',
          vendorName: 'A',
          evaluationNumber: 'VE-2',
          evaluationDate: '2026-10-01',
          regulatoryViolations: 1,
        },
      ],
      (id) => (id === 'a' ? 'A' : ''),
      today,
    );
    expect(v.map((x) => [x.id, x.severity, x.description])).toEqual([
      ['r1', 'High', 'Insurance (A): not met'],
      ['e2', 'High', 'A: 1 regulatory violation in evaluation VE-2'],
      ['r2', 'Medium', 'Audit: past due'],
    ]);
  });
});
