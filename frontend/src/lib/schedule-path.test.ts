import { followers, shiftDate, slackDays } from './schedule-path';

const tasks = [
  { id: 'survey', startDate: '2027-01-01', endDate: '2027-01-05' },
  { id: 'build', startDate: '2027-01-06', endDate: '2027-01-20', dependencies: ['survey'] },
  { id: 'paint', startDate: '2027-01-06', endDate: '2027-01-10', dependencies: ['survey'] },
  { id: 'install', startDate: '2027-01-21', endDate: '2027-01-25', dependencies: ['build', 'paint'] },
];

describe('schedule path', () => {
  it('gives no slack to the longest chain and the free days to the others', () => {
    const slack = slackDays(tasks);
    expect(slack.get('survey')).toBe(0);
    expect(slack.get('build')).toBe(0);
    expect(slack.get('install')).toBe(0);
    expect(slack.get('paint')).toBe(10);
  });

  it('survives tasks that depend on each other', () => {
    expect(() => slackDays([{ ...tasks[0], dependencies: ['build'] }, tasks[1]])).not.toThrow();
  });

  it('finds every task that follows', () => {
    expect([...followers(tasks, ['build'])].sort()).toEqual(['build', 'install']);
  });

  it('moves a date across a month', () => {
    expect(shiftDate('2027-01-30', 3)).toBe('2027-02-02');
  });
});
