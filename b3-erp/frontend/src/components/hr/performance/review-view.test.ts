import { currentRating, goalCounts, reviewActivity, reviewKind, reviewStage, toReviewView } from './review-view';

describe('review-view', () => {
  const today = new Date(2026, 11, 19);

  it('maps workflow status to a list stage', () => {
    expect(reviewStage('Completed', '2026-01-01', today)).toBe('completed');
    expect(reviewStage('Scheduled', '2027-01-01', today)).toBe('pending');
    expect(reviewStage('Manager Review', '2027-01-01', today)).toBe('in_progress');
    expect(reviewStage('Self Assessment', '2026-12-01', today)).toBe('overdue');
    expect(reviewStage('Cancelled', '2026-12-01', today)).toBe('cancelled');
  });

  it('maps type and cycle', () => {
    expect(reviewKind('Probation Review', 'Annual')).toBe('probation');
    expect(reviewKind('Performance Review', 'Half Yearly')).toBe('mid_year');
    expect(reviewKind('Appraisal', 'Annual')).toBe('annual');
  });

  it('uses the most advanced rating', () => {
    expect(currentRating({ selfRating: '4', managerRating: '3.5' })).toBe(3.5);
    expect(currentRating({ selfRating: 4, calibratedRating: 3 })).toBe(3);
    expect(currentRating({})).toBeNull();
  });

  it('builds the view and activity from recorded fields only', () => {
    const v = toReviewView({
      id: 'r1', status: 'Completed', reviewPeriodFrom: '2026-04-01', reviewPeriodTo: '2026-09-30',
      strengths: ['Quality'], areasOfImprovement: null, goals: [{ description: 'Ship', achievement: 110 }, { description: 'Train', achievement: 50 }],
      createdAt: '2026-10-01T00:00:00Z', selfAssessmentDate: '2026-10-05', selfRating: 4, managerReviewDate: '2026-10-10', managerRating: 3.5,
    }, today);
    expect(v.period).toBe('2026-04-01 to 2026-09-30');
    expect(v.strengths).toEqual(['Quality']);
    expect(v.areasOfImprovement).toEqual([]);
    expect(goalCounts(v)).toEqual({ set: 2, achieved: 1 });
    expect(reviewActivity({ createdAt: '2026-10-01', selfAssessmentDate: '2026-10-05' }).map((a) => a.action)).toEqual([
      'Self-assessment submitted',
      'Review created',
    ]);
  });
});
