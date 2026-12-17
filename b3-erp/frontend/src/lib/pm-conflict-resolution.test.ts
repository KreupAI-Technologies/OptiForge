import { planConflictResolution } from './pm-conflict-resolution';

const alloc = (id: string, allocation: number, startDate: string, endDate: string) =>
  ({ id, allocation, startDate, endDate }) as any;

describe('planConflictResolution', () => {
  it('splits the later booking of a pair to what the other leaves', () => {
    const plan = planConflictResolution([alloc('b', 60, '2026-02-10', '2026-02-20'), alloc('a', 70, '2026-02-01', '2026-02-15')])!;
    expect(plan.target.id).toBe('b');
    expect(plan.splitTo).toBe(30);
    expect(plan.othersEnd).toBe('2026-02-15');
  });

  it('counts every other booking of a cumulative conflict', () => {
    const plan = planConflictResolution([
      alloc('a', 40, '2026-02-01', '2026-02-28'),
      alloc('b', 40, '2026-02-05', '2026-03-10'),
      alloc('c', 40, '2026-02-10', '2026-02-20'),
    ])!;
    expect(plan.target.id).toBe('c');
    expect(plan.splitTo).toBe(20); // 40 + 40 + 20 = 100, not 40 + 60 + 40
    expect(plan.othersEnd).toBe('2026-03-10');
  });

  it('cannot split when the others already fill the day', () => {
    const plan = planConflictResolution([
      alloc('a', 40, '2026-02-01', '2026-02-28'),
      alloc('b', 40, '2026-02-02', '2026-02-28'),
      alloc('c', 30, '2026-02-03', '2026-02-28'),
      alloc('d', 30, '2026-02-04', '2026-02-28'),
    ])!;
    expect(plan.splitTo).toBeLessThanOrEqual(0);
  });
});
