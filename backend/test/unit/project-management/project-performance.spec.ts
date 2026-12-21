import {
  plannedPercent,
  PProject,
  projectPerformance,
} from '../../../src/modules/project-management/services/project-performance';

const proj = (p: Partial<PProject>): PProject => ({
  id: 'p1',
  code: 'PRJ-1',
  name: 'Kitchen',
  status: 'active',
  start: '2026-01-01',
  end: '2026-12-31',
  progress: 0,
  budget: 0,
  actualCost: 0,
  ...p,
});

describe('project performance', () => {
  it('planned percent is the elapsed share of the window', () => {
    expect(plannedPercent('2026-01-01', '2026-01-11', '2026-01-06')).toBe(50);
    expect(plannedPercent('2026-01-01', '2026-01-11', '2027-01-01')).toBe(100);
    expect(plannedPercent(null, '2026-01-11', '2026-01-06')).toBeNull();
  });

  it('SPI, CPI, milestones, quality, issues and health per project', () => {
    const out = projectPerformance(
      {
        projects: [
          proj({
            id: 'a',
            code: 'A',
            name: 'Alpha',
            start: '2026-01-01',
            end: '2026-01-11',
            progress: 40,
            budget: 1000,
            actualCost: 500,
          }),
          proj({
            id: 'b',
            code: 'B',
            name: 'Beta',
            start: '2026-01-01',
            end: '2026-01-11',
            progress: 50,
            budget: 1000,
            actualCost: 500,
          }),
          proj({ id: 'c', code: 'C', name: 'Gamma', status: 'completed' }),
        ],
        milestones: [
          {
            projectId: 'a',
            dueDate: '2026-01-03',
            completedDate: '2026-01-02',
            status: 'completed',
          },
          {
            projectId: 'a',
            dueDate: '2026-01-04',
            completedDate: '2026-01-05',
            status: 'completed',
          },
          { projectId: 'b', dueDate: '2026-01-02', completedDate: null, status: 'pending' },
          { projectId: 'b', dueDate: '2026-01-03', completedDate: null, status: 'pending' },
        ],
        tasks: [
          { projectId: 'a', status: 'completed', closedOn: '2026-01-05' },
          { projectId: 'a', status: 'in_progress', closedOn: '2026-01-05' },
        ],
        inspections: [
          {
            projectId: null,
            projectName: 'Alpha',
            date: '2026-01-04',
            passed: 9,
            failed: 1,
            defects: 2,
            criticalDefects: 0,
          },
        ],
        issues: [
          { projectRef: 'A', status: 'open', priority: 'High' },
          { projectRef: 'A', status: 'closed', priority: 'High' },
        ],
      },
      '2026-01-06',
    );
    const a = out.projects.find((p) => p.id === 'a')!;
    expect(a).toMatchObject({
      plannedProgress: 50,
      spi: 0.8,
      cpi: 0.8,
      milestonesOnTime: 50,
      qualityPassRate: 90,
      defects: 2,
      openIssues: 1,
      openHighIssues: 1,
      tasksDone: 1,
      status: 'at-risk',
    });
    const b = out.projects.find((p) => p.id === 'b')!;
    expect(b).toMatchObject({ spi: 1, cpi: 1, milestonesOverdue: 2, status: 'critical' });
    expect(out.projects.find((p) => p.id === 'c')!.status).toBe('closed');
    expect(out.summary).toMatchObject({
      projects: 3,
      live: 2,
      atRisk: 1,
      critical: 1,
      avgSPI: 0.9,
      avgCPI: 0.9,
      milestoneOnTime: 50,
      qualityPassRate: 90,
      openHighIssues: 1,
    });
    expect(out.summary.costVariance).toBe(-100);
    expect(out.velocity).toHaveLength(8);
    expect(out.velocity[7].tasksClosed).toBe(1);
    expect(out.upcomingMilestones.map((m) => [m.projectId, m.days])).toEqual([
      ['b', -4],
      ['b', -3],
    ]);
    expect(out.quality[5]).toMatchObject({
      month: 'Jan',
      inspections: 1,
      passRate: 90,
      defects: 2,
    });
  });
});
