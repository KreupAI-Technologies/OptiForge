import { WorkflowApproval } from '../../../src/modules/workflow/entities/workflow-approval.entity';
import { approvalReport } from '../../../src/modules/workflow/services/approval-report';

const now = new Date('2026-12-23T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);

type Step = {
  approver: string;
  status?: string;
  decided?: number;
  comments?: string;
  role?: string;
};
let next = 0;
/** An approval raised `raised` hours ago; steps have the default 24-hour deadline. */
const approval = (raised: number, steps: Step[], over: Partial<WorkflowApproval> = {}) =>
  ({
    id: `a${++next}`,
    approvalType: 'boq',
    status: 'pending',
    currentStep: 1,
    createdAt: ago(raised),
    createdBy: 'EMP1',
    steps: steps.map((s, i) => ({
      stepNumber: i + 1,
      approverId: s.approver,
      approverRole: s.role ?? 'finance_manager',
      status: s.status ?? 'pending',
      decidedAt: s.decided === undefined ? null : ago(s.decided),
      comments: s.comments ?? null,
    })),
    ...over,
  }) as unknown as WorkflowApproval;

const report = (rows: WorkflowApproval[], days = 30) =>
  approvalReport(rows, days, new Map([['EMP1', 'Asha Rao']]), now);

describe('approvalReport', () => {
  it('has no measures without approvals', () => {
    const r = report([]);
    expect(r.summary).toMatchObject({
      total: 0,
      complianceRate: null,
      averageApprovalHours: null,
      averageResponseHours: null,
    });
    expect(r.byType).toEqual([]);
    expect(r.delays).toEqual([]);
    expect(r.activity).toEqual([]);
    expect(r.trend.every((b) => b.total === 0 && b.complianceRate === null)).toBe(true);
  });

  it('counts on time, approaching and breached approvals', () => {
    const r = report([
      approval(100, [{ approver: 'EMP1', status: 'approved', decided: 90 }], {
        status: 'approved',
        completedAt: ago(90),
      }),
      approval(22, [{ approver: 'EMP1' }]),
      approval(30, [{ approver: 'EMP2' }]),
      approval(2, [{ approver: 'EMP2' }]),
    ]);
    expect(r.summary).toEqual({
      total: 4,
      completed: 1,
      onTime: 2,
      approaching: 1,
      breached: 1,
      complianceRate: 75,
      averageApprovalHours: 10,
      averageResponseHours: 10,
    });
    expect(r.waiting).toEqual({ open: 3, approaching: 1, overdue: 1 });
    expect(r.approvers).toEqual([
      expect.objectContaining({
        approverName: 'Asha Rao',
        tasks: 2,
        onTime: 2,
        averageResponseHours: 10,
        complianceRate: 100,
      }),
      expect.objectContaining({
        approverName: 'EMP2',
        tasks: 2,
        onTime: 1,
        averageResponseHours: null,
        complianceRate: 50,
      }),
    ]);
  });

  it('measures delays per type and stage from when the step was reached', () => {
    const r = report([
      approval(
        100,
        [
          { approver: 'EMP1', status: 'approved', decided: 90 },
          {
            approver: 'EMP2',
            role: 'general_manager',
            status: 'approved',
            decided: 60,
            comments: ' On site ',
          },
        ],
        { status: 'approved', completedAt: ago(60) },
      ),
      approval(34, [{ approver: 'EMP1' }]),
    ]);
    expect(r.delays).toEqual([
      {
        approvalType: 'boq',
        stage: 'finance_manager',
        delayCount: 1,
        stillWaiting: 1,
        averageDelayHours: 10,
        maxDelayHours: 10,
        comments: [],
      },
      {
        approvalType: 'boq',
        stage: 'general_manager',
        delayCount: 1,
        stillWaiting: 0,
        averageDelayHours: 6,
        maxDelayHours: 6,
        comments: ['On site'],
      },
    ]);
  });

  it('does not hold steps against anyone once the approval is closed', () => {
    const r = report([
      approval(
        200,
        [{ approver: 'EMP1', status: 'rejected', decided: 190 }, { approver: 'EMP2' }],
        { status: 'rejected', completedAt: new Date(ago(190).getTime() + 40) },
      ),
      approval(200, [{ approver: 'EMP2' }], { status: 'cancelled', completedAt: ago(195) }),
    ]);
    expect(r.summary).toMatchObject({ breached: 0, averageApprovalHours: 10 });
    expect(r.waiting).toEqual({ open: 0, approaching: 0, overdue: 0 });
    expect(r.approvers.find((a) => a.approverId === 'EMP2')?.tasks).toBe(1);
  });

  it('counts an older approval as waiting, not as part of the period', () => {
    const r = report([approval(40 * 24, [{ approver: 'EMP1' }])]);
    expect(r.summary.total).toBe(0);
    expect(r.delays).toEqual([]);
    expect(r.waiting).toEqual({ open: 1, approaching: 0, overdue: 1 });
  });

  it('splits the period into days, weeks or 30-day spans, each approval in one', () => {
    const rows = [1, 24, 100, 167].map((h) => approval(h, [{ approver: 'EMP1' }]));
    for (const [days, buckets] of [
      [7, 7],
      [30, 4],
      [90, 12],
      [365, 12],
    ]) {
      const { trend } = report(rows, days);
      expect(trend).toHaveLength(buckets);
      expect(trend.reduce((sum, b) => sum + b.total, 0)).toBe(4);
      expect(trend[trend.length - 1].to).toBe(now.toISOString());
    }
  });

  it('lists the latest events first with the names it knows', () => {
    const r = report([
      approval(50, [{ approver: 'EMP1', status: 'approved', decided: 20 }], {
        status: 'approved',
        completedAt: ago(20),
      }),
    ]);
    expect(r.activity.map((a) => [a.type, a.actor, a.at])).toEqual([
      ['approved', 'Asha Rao', ago(20).toISOString()],
      ['breached', 'Asha Rao', ago(26).toISOString()],
      ['created', 'Asha Rao', ago(50).toISOString()],
    ]);
  });
});
