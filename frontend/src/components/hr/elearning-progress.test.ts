import { summariseElearning } from './elearning-progress';

describe('summariseElearning', () => {
  const courses = [
    { id: 'c1', title: 'Safety', certification: true },
    { id: 'c2', title: 'Excel' },
  ];
  const now = new Date('2026-12-16T10:00:00Z'); // Wednesday

  it('sums time, counts completions and certificates', () => {
    const s = summariseElearning(
      [
        { id: 'p1', courseId: 'c1', status: 'completed', progressPct: 100, timeSpentMinutes: 90, enrollmentDate: '2026-12-01', updatedAt: '2026-12-15T09:00:00Z', employeeName: 'A' },
        { id: 'p2', courseId: 'c1', status: 'in_progress', progressPct: 50, timeSpentMinutes: 30, enrollmentDate: '2026-12-14' },
        { id: 'p3', courseId: 'c2', status: 'completed', progressPct: 100, timeSpentMinutes: 60, enrollmentDate: '2026-12-02', updatedAt: '2026-12-10T00:00:00Z' },
      ],
      courses,
      now,
    );
    expect(s.totalHours).toBe(3);
    expect(s.completed).toBe(2);
    expect(s.inProgress).toBe(1);
    expect(s.certificationsEarned).toBe(1);
    expect(s.completionRate).toBe(67);
    expect(s.courses[0]).toMatchObject({ name: 'Safety', enrolled: 2, completed: 1, avgProgress: 75, hours: 2 });
    expect(s.achievements).toEqual([{ id: 'p1', employeeName: 'A', course: 'Safety', date: '2026-12-15' }]);
    const last = s.weekly[s.weekly.length - 1];
    expect(last).toEqual({ week: '12-14', enrolments: 1, completions: 1 });
  });

  it('has no completion rate without enrolments', () => {
    expect(summariseElearning([], courses, now).completionRate).toBeNull();
  });
});
