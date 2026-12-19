import { upcomingHrEvents } from './hr-upcoming-events.service';

jest.mock('@/lib/api-client', () => ({ __esModule: true, default: {} }));

it('merges holidays, trainings and review windows from today, soonest first', () => {
  const events = upcomingHrEvents(
    [{ name: 'Old', date: '2026-01-26' }, { name: 'Republic Day', date: '2027-01-26' }],
    [{ title: 'Forklift safety', startDate: '2027-01-10', status: 'Scheduled' }, { title: 'Done', startDate: '2027-01-11', status: 'Cancelled' }],
    [{ cycleName: 'FY27 H1', selfAppraisalStart: '2027-02-01', managerReviewStart: null, endDate: '2027-03-31' }],
    '2026-12-19',
  );
  expect(events.map((e) => [e.date, e.title])).toEqual([
    ['2027-01-10', 'Training: Forklift safety'],
    ['2027-01-26', 'Republic Day'],
    ['2027-02-01', 'FY27 H1: self appraisal opens'],
    ['2027-03-31', 'FY27 H1: closes'],
  ]);
});
