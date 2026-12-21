import { categoryBucket, enrollmentHours, trainingHoursReport } from './training-hours';

describe('training hours report', () => {
  const today = new Date(2026, 11, 19); // 19 Dec 2026

  it('counts completed duration, ongoing progress share, nothing else', () => {
    expect(enrollmentHours({ duration: 8, status: 'completed' })).toBe(8);
    expect(enrollmentHours({ duration: 10, status: 'ongoing', progress: 40 })).toBe(4);
    expect(enrollmentHours({ duration: 10, status: 'upcoming' })).toBe(0);
    expect(enrollmentHours({ duration: 10, status: 'rejected' })).toBe(0);
  });

  it('buckets categories', () => {
    expect(categoryBucket('Safety & Compliance')).toBe('compliance');
    expect(categoryBucket('Leadership')).toBe('softSkills');
    expect(categoryBucket('Technical')).toBe('technical');
    expect(categoryBucket('Onboarding')).toBe('other');
  });

  it('builds months, modes, totals and the previous period', () => {
    const r = trainingHoursReport(
      [
        { employeeId: 'e1', category: 'Technical', mode: 'Online', duration: 8, status: 'completed', completedAt: '2026-12-05' },
        { employeeId: 'e2', category: 'Leadership', mode: 'Classroom', duration: 4, status: 'completed', startDate: '2026-08-10' },
        { employeeId: 'e1', category: 'Safety', mode: 'Online', duration: 10, status: 'ongoing', progress: 50, startDate: '2026-12-01' },
        { employeeId: 'e3', category: 'Technical', mode: 'Online', duration: 6, status: 'completed', completedAt: '2026-04-02' },
        { employeeId: 'e4', category: 'Technical', mode: 'Online', duration: 6, status: 'completed', completedAt: '2025-01-02' },
      ],
      'Last 6 Months',
      today,
    );
    expect(r.months.map((m) => m.month)).toEqual(['Jul 26', 'Aug 26', 'Sep 26', 'Oct 26', 'Nov 26', 'Dec 26']);
    expect(r.months[5]).toMatchObject({ technical: 8, compliance: 5 });
    expect(r.months[1].softSkills).toBe(4);
    expect(r.totalHours).toBe(17);
    expect(r.previousTotalHours).toBe(6);
    expect(r.employees).toBe(2);
    expect(r.avgPerEmployee).toBe(8.5);
    expect(r.peakMonth).toEqual({ month: 'Dec 26', hours: 13 });
    expect(r.topMode).toEqual({ name: 'Online', share: 76 });
  });

  it('year to date runs from January', () => {
    const r = trainingHoursReport([], 'Year to Date', today);
    expect(r.months).toHaveLength(12);
    expect(r.peakMonth).toBeNull();
    expect(r.topMode).toBeNull();
  });
});
