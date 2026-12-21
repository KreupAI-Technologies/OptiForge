import {
  taskFacts,
  WTask,
  workflowReport,
} from '../../../src/modules/project-management/services/workflow-report';

const task = (p: Partial<WTask>): WTask => ({
  id: 't',
  name: 'Task',
  phase: 'Design',
  status: 'In Progress',
  progress: 0,
  assignee: null,
  start: null,
  end: null,
  baselineStart: null,
  baselineEnd: null,
  ...p,
});

describe('workflow report', () => {
  it('task delay: done tasks against baseline end, open tasks against today', () => {
    expect(
      taskFacts(
        task({
          status: 'Completed',
          start: '2026-03-01',
          end: '2026-03-12',
          baselineStart: '2026-03-01',
          baselineEnd: '2026-03-10',
        }),
        '2026-04-01',
      ),
    ).toMatchObject({ done: true, planned: 10, actual: 12, delay: 2, overdue: false });
    expect(taskFacts(task({ start: '2026-03-25', end: '2026-03-28' }), '2026-04-01')).toMatchObject(
      { done: false, planned: 4, actual: 8, delay: 4, overdue: true },
    );
  });

  it('stages, bottlenecks, throughput and assignee load', () => {
    const out = workflowReport(
      [
        task({
          id: 'a',
          phase: 'Design',
          status: 'Completed',
          progress: 100,
          assignee: 'Asha',
          start: '2026-02-01',
          end: '2026-02-10',
          baselineStart: '2026-02-01',
          baselineEnd: '2026-02-10',
        }),
        task({
          id: 'b',
          phase: 'Production',
          status: 'Completed',
          progress: 100,
          assignee: 'Ravi',
          start: '2026-03-01',
          end: '2026-03-15',
          baselineStart: '2026-03-01',
          baselineEnd: '2026-03-10',
        }),
        task({
          id: 'c',
          phase: 'Production',
          status: 'Blocked',
          assignee: 'Ravi',
          start: '2026-03-20',
          end: '2026-03-25',
        }),
        task({
          id: 'd',
          phase: null,
          status: 'Not Started',
          start: '2026-05-01',
          end: '2026-05-10',
        }),
      ],
      '2026-04-01',
      3,
    );
    expect(out.summary).toMatchObject({
      tasks: 4,
      done: 2,
      open: 2,
      overdue: 1,
      blocked: 1,
      onTimeRate: 50,
      baselined: 2,
    });
    const prod = out.stages.find((s) => s.stage === 'Production')!;
    expect(prod).toMatchObject({
      tasks: 2,
      done: 1,
      blocked: 1,
      overdue: 1,
      delayDays: 12,
      offset: 28,
    });
    expect(out.stages.map((s) => s.stage)).toContain('Unassigned');
    expect(out.bottlenecks[0]).toMatchObject({
      stage: 'Production',
      delayDays: 12,
      impact: 'High',
    });
    expect(out.throughput).toEqual([
      { month: 'Feb', completed: 1, due: 1 },
      { month: 'Mar', completed: 1, due: 2 },
      { month: 'Apr', completed: 0, due: 0 },
    ]);
    expect(out.assignees[0]).toMatchObject({
      assignee: 'Ravi',
      open: 1,
      overdue: 1,
      done: 1,
      onTime: 0,
    });
  });
});
