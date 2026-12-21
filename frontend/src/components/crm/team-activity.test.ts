import { teamActivity } from './team-activity';

describe('teamActivity', () => {
  const now = new Date('2026-12-19T10:00:00');
  it('counts activities per assignee from the records', () => {
    const rows = teamActivity(
      [
        { type: 'call', assignedTo: 'Asha Rao', status: 'completed', dueDate: '2026-12-19T09:00:00', completedDate: '2026-12-19T09:30:00' },
        { type: 'meeting', assignedTo: 'Asha Rao', status: 'scheduled', dueDate: '2026-12-19T15:00:00' },
        { type: 'email', assignedTo: 'Asha Rao', status: 'completed', dueDate: '2026-12-10T09:00:00' },
        { type: 'task', assignedTo: 'Ben', status: 'pending', dueDate: '2026-12-20T09:00:00' },
        { type: 'task', assignedTo: '', status: 'pending', dueDate: '' },
      ],
      undefined,
      now,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      name: 'Asha Rao',
      avatar: 'AR',
      tasksTotal: 3,
      tasksCompleted: 2,
      callsToday: 1,
      meetingsToday: 1,
      emailsSent: 1,
      productivityScore: 67,
    });
    expect(rows[1]).toMatchObject({ name: 'Ben', tasksTotal: 1, productivityScore: 0 });
  });
});
