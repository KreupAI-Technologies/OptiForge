import { operatorFromMemberId, toWorkload, workingDays } from './workload-insights';

const now = new Date('2026-12-19T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

const centres = [
  {
    id: 'wc1',
    workCenterName: 'CNC',
    workingHoursPerDay: 8,
    workingDaysPerWeek: 6,
    assignedOperators: [
      { operatorId: 'op1', operatorName: 'Asha Rao', isPrimary: true },
      { operatorId: 'op2', operatorName: 'Ben Das', isPrimary: false },
    ],
  },
];

describe('workload insights', () => {
  it('counts working days per timeframe', () => {
    expect(workingDays('day', 6)).toBe(1);
    expect(workingDays('week', 6)).toBe(6);
    expect(workingDays('month', 6)).toBe(26);
    expect(workingDays('week', 0)).toBe(5);
  });

  it('builds teams from work centres and shop-floor entries', () => {
    const view = toWorkload(
      [
        { id: 'e1', status: 'In Progress', workCenterId: 'wc1', operatorId: 'op1', operatorName: 'Asha Rao', workOrderId: 'wo1', workOrderNumber: 'WO-1', operationName: 'Cut', standardTimeMinutes: 600, durationMinutes: 120 },
        { id: 'e2', status: 'Completed', workCenterId: 'wc1', operatorId: 'op1', operatorName: 'Asha Rao', endTime: daysAgo(2), standardTimeMinutes: 180, durationMinutes: 240, efficiencyPercentage: 75 },
        { id: 'e3', status: 'Completed', workCenterId: 'wc1', operatorId: 'op1', endTime: daysAgo(20), standardTimeMinutes: 600, durationMinutes: 600, efficiencyPercentage: 100 },
        { id: 'e4', status: 'Pending', workCenterId: 'wc1', standardTimeMinutes: 60 },
        { id: 'e5', status: 'Cancelled', workCenterId: 'wc1', operatorId: 'op2', standardTimeMinutes: 600 },
      ],
      centres,
      'week',
      now,
      [{ id: 'wo1', priority: 'Critical', plannedEndDate: '2026-12-24' }],
    );

    expect(view.teams).toHaveLength(1);
    const team = view.teams[0];
    expect(team.teamName).toBe('CNC');
    expect(team.totalCapacity).toBe(96);
    const asha = team.members.find((m) => m.name === 'Asha Rao')!;
    expect(asha.role).toBe('Primary operator');
    expect(asha.capacity).toBe(48);
    expect(asha.allocated).toBe(13); // 600 open + 180 completed this week (min)
    expect(asha.completed).toBe(4);
    expect(asha.efficiency).toBe(75);
    const ben = team.members.find((m) => m.name === 'Ben Das')!;
    expect(ben.allocated).toBe(0);

    expect(view.unassignedTasks).toBe(1);
    expect(view.tasks).toEqual([
      expect.objectContaining({ id: 'e1', name: 'WO-1 · Cut', priority: 'urgent', estimatedHours: 10, completedHours: 2, status: 'in_progress', assignedTo: asha.id }),
    ]);
    expect(view.tasks[0].dueDate?.toISOString().slice(0, 10)).toBe('2026-12-24');
  });

  it('maps a member back to the operator to write', () => {
    const view = toWorkload([{ id: 'x', status: 'Pending', operatorName: 'Chen Li' }], [], 'day', now);
    const member = view.teams[0].members[0];
    expect(operatorFromMemberId(member)).toEqual({ operatorName: 'Chen Li' });
    const withId = toWorkload([], centres, 'day', now).teams[0].members[0];
    expect(operatorFromMemberId(withId)).toEqual({ operatorId: 'op1', operatorName: 'Asha Rao' });
  });
});
