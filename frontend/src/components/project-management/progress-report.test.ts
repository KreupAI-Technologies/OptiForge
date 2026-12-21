import { progressReport } from './progress-report';

describe('progressReport', () => {
  const today = new Date('2026-12-19T10:00:00Z');

  it('averages each work package latest completion', () => {
    const r = progressReport(
      [
        { id: '1', date: '2026-12-01', workPackage: 'Civil', completionPercent: 40, laborDeployed: 5, hoursWorked: 40 },
        { id: '2', date: '2026-12-10', workPackage: 'Civil', completionPercent: 60, laborDeployed: 6, hoursWorked: 48, safetyIncidents: 1 },
        { id: '3', date: '2026-12-12', workPackage: 'Electrical', completionPercent: 20, issues: 'Cable late', status: 'Submitted' },
        { id: '4', date: '2026-10-01', workPackage: 'Survey', completionPercent: 100, laborDeployed: 2 },
      ],
      today,
    );
    expect(r.overallProgress).toBe(60); // (60 + 20 + 100) / 3
    expect(r.packages.map((p) => [p.name, p.percent])).toEqual([['Civil', 60], ['Electrical', 20], ['Survey', 100]]);
    expect(r.last30).toEqual({ entries: 3, labour: 11, hours: 88, incidents: 1, photos: 0 });
    expect(r.recent[0].id).toBe('3');
    expect(r.issues).toEqual([{ id: '3', date: '2026-12-12', workPackage: 'Electrical', text: 'Cable late' }]);
    expect(r.byStatus).toEqual({ Draft: 3, Submitted: 1 });
  });

  it('has no progress figure without entries', () => {
    const r = progressReport([], today);
    expect(r.overallProgress).toBeNull();
    expect(r.packages).toEqual([]);
  });
});

import { progressComparison } from './progress-report';

describe('progressComparison', () => {
  it('compares latest completion with the target and last week', () => {
    const rows = [
      { id: '1', date: '2026-12-05', workPackage: 'Civil', completionPercent: 40 },
      { id: '2', date: '2026-12-18', workPackage: 'Civil', completionPercent: 85 },
      { id: '3', date: '2026-12-01', workPackage: 'Electrical', completionPercent: 20 },
      { id: '4', date: '2026-12-15', workPackage: 'Plumbing', completionPercent: 30 },
      { id: '5', date: '2026-12-16', workPackage: 'Survey', completionPercent: 100 },
    ];
    expect(progressComparison(rows, 80, new Date('2026-12-19T10:00:00Z'))).toEqual([
      { name: 'Civil', actual: 85, weekAgo: 40, gain: 45, status: 'On Target' },
      { name: 'Electrical', actual: 20, weekAgo: 20, gain: 0, status: 'Stalled' },
      { name: 'Plumbing', actual: 30, weekAgo: 0, gain: 30, status: 'Moving' },
      { name: 'Survey', actual: 100, weekAgo: 0, gain: 100, status: 'Complete' },
    ]);
  });
});
