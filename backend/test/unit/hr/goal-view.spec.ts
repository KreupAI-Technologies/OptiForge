import { goalHealth, goalsInScope, goalView } from '../../../src/modules/hr/performance/goal-view';

const TODAY = '2026-12-20';
const row = (
  id: string,
  recordType: string,
  data: Record<string, any>,
  status = 'in_progress',
) => ({
  id,
  recordType,
  title: id,
  status,
  data,
  createdAt: '2026-01-01T00:00:00Z',
});

describe('goal view', () => {
  it('derives health from progress, dates and status', () => {
    const base = { status: 'in_progress', startDate: '2026-01-01', dueDate: '2027-01-01' };
    expect(goalHealth({ ...base, progress: 100 }, TODAY)).toBe('completed');
    expect(goalHealth({ ...base, progress: 90 }, TODAY)).toBe('on_track');
    // ~97% of time gone, 50% done
    expect(goalHealth({ ...base, progress: 50 }, TODAY)).toBe('at_risk');
    expect(goalHealth({ ...base, dueDate: '2026-12-01', progress: 99 }, TODAY)).toBe('overdue');
    expect(goalHealth({ ...base, status: 'draft', progress: 0 }, TODAY)).toBe('draft');
    expect(goalHealth({ ...base, dueDate: null, progress: 0 }, TODAY)).toBe('on_track');
  });

  it('reads the goal fields the goal form saves', () => {
    const v = goalView(
      row('g', 'team-goal', {
        owner: 'Asha',
        employeeId: 'e1',
        department: 'Ops',
        dueDate: '2027-03-31',
        weight: 30,
        target: 'scrap < 2%',
        progress: 40,
        updates: [{ at: '2026-12-01T00:00:00Z' }],
      }),
      TODAY,
    );
    expect(v).toMatchObject({
      level: 'team',
      owner: 'Asha',
      department: 'Ops',
      weight: 30,
      target: 'scrap < 2%',
      progress: 40,
      updates: 1,
      startDate: '2026-01-01',
    });
    expect(
      goalView(
        row('s', 'set-goal', { category: 'department', kpis: ['a', 'b'], endDate: '2027-01-01' }),
        TODAY,
      ),
    ).toMatchObject({ level: 'department', target: 'a; b', dueDate: '2027-01-01' });
  });

  it('filters by scope and skips non-goal rows', () => {
    const rows = [
      row('a', 'my-goal', { employeeId: 'me', dueDate: '2027-02-01' }),
      row('b', 'my-goal', { employeeId: 'other', dueDate: '2027-01-01' }),
      row('c', 'team-goal', {}),
      row('d', 'department-goal', {}),
      row('f', 'feedback-given', {}),
    ];
    expect(goalsInScope(rows, 'mine', 'me', TODAY).map((g) => g.id)).toEqual(['a']);
    expect(goalsInScope(rows, 'mine', null, TODAY)).toEqual([]);
    expect(goalsInScope(rows, 'team', null, TODAY).map((g) => g.id)).toEqual(['c']);
    expect(goalsInScope(rows, 'department', null, TODAY).map((g) => g.id)).toEqual(['d']);
    expect(goalsInScope(rows, 'all', null, TODAY).map((g) => g.id)).toEqual(['b', 'a', 'c', 'd']);
  });
});
