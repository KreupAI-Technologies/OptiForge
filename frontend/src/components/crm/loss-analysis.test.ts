import { analyseLoss } from './loss-analysis';

const deals = [
  { id: '1', value: 100, lossReason: 'Price', competitor: 'Acme', daysToClose: 60, source: 'Web' },
  { id: '2', value: 300, lossReason: 'Price', competitor: 'Acme', daysToClose: 20, source: 'Referral' },
  { id: '3', value: 50, lossReason: 'Timing', competitor: '', daysToClose: null, source: 'Web' },
];

describe('analyseLoss', () => {
  it('compares a deal with the other losses', () => {
    expect(analyseLoss(deals[0], deals)).toEqual({
      sameReason: { count: 2, value: 400, share: 66.7 },
      sameCompetitor: { count: 2, value: 400 },
      avgDaysInPipeline: 20,
      sameSource: 2,
    });
  });

  it('has no competitor block without a competitor', () => {
    expect(analyseLoss(deals[2], deals).sameCompetitor).toBeNull();
  });
});
