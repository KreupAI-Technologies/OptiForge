import { approvalSteps, balanceRows, decisionHours, departmentCoverage, policyChecks, toLeaveRequestView } from './leave-view';

const app = {
  id: 'a1',
  applicationNumber: 'LA-1',
  employeeId: 'e1',
  leaveTypeId: 't1',
  fromDate: '2026-12-22',
  toDate: '2026-12-24',
  totalDays: '3',
  status: 'Approved',
  applicationDate: '2026-12-20T10:00:00Z',
  finalApproverName: 'Meera',
  finalApprovalDate: '2026-12-20T16:00:00Z',
  handoverTo: 'Ravi',
  attachments: [{ fileName: 'note.pdf', fileUrl: '/api/v1/attachments/x/download' }],
};
const types = [{ id: 't1', name: 'Casual Leave' }];
const emp = { id: 'e1', employeeCode: 'EMP-1', firstName: 'Asha', lastName: 'Rao', departmentId: 'd1', department: { name: 'Stores' }, designation: { title: 'Clerk' } };

describe('leave view', () => {
  it('maps API rows to the page view', () => {
    const v = toLeaveRequestView(app, emp, types);
    expect(v).toEqual(expect.objectContaining({
      employeeName: 'Asha Rao', department: 'Stores', position: 'Clerk', leaveType: 'Casual Leave',
      startDate: '2026-12-22', endDate: '2026-12-24', totalDays: 3, status: 'approved', approvedBy: 'Meera',
    }));
    expect(v.attachments).toEqual([{ name: 'note.pdf', url: '/api/v1/attachments/x/download' }]);
  });

  it('lists only steps that happened and the decision time', () => {
    expect(approvalSteps(app).map((s) => s.stage)).toEqual(['Submitted', 'Approved']);
    expect(approvalSteps({ ...app, status: 'Submitted', finalApproverName: null, finalApprovalDate: null }).map((s) => s.state)).toEqual(['done', 'waiting']);
    expect(decisionHours(app)).toBe(6);
  });

  it('computes balances, cover and checks', () => {
    const bal = balanceRows(
      [
        { employeeId: 'e1', leaveTypeId: 't1', year: 2026, allocated: 12, carriedForward: 2, used: 5, pending: 1, available: 9 },
        { employeeId: 'e2', leaveTypeId: 't1', year: 2026, allocated: 12, available: 12 },
      ],
      types, 'e1', 2026,
    );
    expect(bal).toEqual([{ leaveTypeId: 't1', leaveType: 'Casual Leave', entitled: 14, used: 5, pending: 1, free: 8 }]);

    const cover = departmentCoverage(
      app,
      [emp, { id: 'e2', fullName: 'Ben' }, { id: 'e3', fullName: 'Chen' }],
      [
        { id: 'b', employeeId: 'e2', fromDate: '2026-12-23', toDate: '2026-12-30', status: 'Approved' },
        { id: 'c', employeeId: 'e3', fromDate: '2026-12-22', toDate: '2026-12-22', status: 'Rejected' },
      ],
    );
    expect(cover.map((d) => [d.date, d.available, d.colleaguesOnLeave])).toEqual([
      ['2026-12-22', 2, []],
      ['2026-12-23', 1, ['Ben']],
      ['2026-12-24', 1, ['Ben']],
    ]);

    const checks = policyChecks(toLeaveRequestView(app, emp, types), bal);
    expect(checks.map((c) => [c.label, c.ok])).toEqual([['Balance', true], ['Notice', true], ['Handover', true]]);
  });
});
