import {
  addMonths,
  probationWindow,
  reviewStatus,
  standardSchedule,
  trackingRow,
} from '../../../src/modules/hr/probation/probation-view';

const TODAY = '2026-12-20';
const emp = {
  id: 'e1',
  employeeCode: 'EMP-1',
  firstName: 'Asha',
  lastName: 'Rao',
  joiningDate: '2026-07-01',
  reportingManagerName: 'Ravi',
  department: { name: 'Production' },
  designation: { title: 'Engineer' },
};
const rec = (id: string, recordType: string, status: string, data: Record<string, any>) => ({
  id,
  recordType,
  status,
  data: { employeeId: 'e1', ...data },
});

describe('probation view', () => {
  it('adds months clamping to month end', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-07-01', 6)).toBe('2027-01-01');
  });

  it('uses the probation end date, else joining + default months', () => {
    expect(probationWindow(emp, 6)).toEqual({ joining: '2026-07-01', end: '2027-01-01' });
    expect(probationWindow({ ...emp, probationEndDate: '2027-03-31' }, 6).end).toBe('2027-03-31');
  });

  it('schedules the standard reviews inside the window', () => {
    expect(standardSchedule('2026-07-01', '2027-01-01')).toEqual([
      { reviewType: '1_month', scheduledDate: '2026-08-01' },
      { reviewType: '3_month', scheduledDate: '2026-10-01' },
      { reviewType: 'final', scheduledDate: '2027-01-01' },
    ]);
    expect(standardSchedule('2026-07-01', '2027-04-01').map((s) => s.reviewType)).toEqual([
      '1_month',
      '3_month',
      '6_month',
      'final',
    ]);
  });

  it('marks past open reviews as missed', () => {
    expect(
      reviewStatus(rec('r', 'review', 'scheduled', { scheduledDate: '2026-12-01' }), TODAY),
    ).toBe('missed');
    expect(
      reviewStatus(rec('r', 'review', 'rescheduled', { scheduledDate: '2026-12-30' }), TODAY),
    ).toBe('rescheduled');
    expect(
      reviewStatus(rec('r', 'review', 'completed', { scheduledDate: '2026-12-01' }), TODAY),
    ).toBe('completed');
  });

  it('builds the tracking row from reviews, feedback and decisions', () => {
    const records = [
      rec('r1', 'review', 'completed', {
        scheduledDate: '2026-08-01',
        performanceRating: 4,
        recommendation: 'confirm',
        completedDate: '2026-08-02',
      }),
      rec('r2', 'review', 'completed', {
        scheduledDate: '2026-10-01',
        performanceRating: 3,
        recommendation: 'extend',
        completedDate: '2026-10-03',
      }),
      rec('r3', 'review', 'scheduled', { scheduledDate: '2027-01-01' }),
      rec('f1', 'feedback', 'submitted', {}),
      rec('f2', 'feedback', 'requested', {}),
      {
        id: 'x',
        recordType: 'review',
        status: 'completed',
        data: { employeeId: 'someone-else', performanceRating: 1 },
      },
    ];
    const t = trackingRow(emp, records, TODAY, 6);
    expect(t).toMatchObject({
      name: 'Asha Rao',
      department: 'Production',
      probationEndDate: '2027-01-01',
      daysRemaining: 12,
      status: 'due_soon',
      reviewsCompleted: 2,
      totalReviews: 3,
      overallRating: 3.5,
      performanceScore: 70,
      feedbackReceived: 1,
      feedbackPending: 1,
      lastReviewDate: '2026-10-03',
      nextReviewDate: '2027-01-01',
      recommendation: 'extend',
      probationPeriod: 6,
    });
    expect(trackingRow(emp, [], '2027-02-01', 6).status).toBe('overdue');
    expect(trackingRow(emp, [], '2026-08-01', 6)).toMatchObject({
      status: 'ongoing',
      recommendation: 'pending',
      reviewsCompleted: 0,
    });
  });
});
