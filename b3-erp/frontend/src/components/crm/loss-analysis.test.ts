import { analyseLoss } from './loss-analysis';

const deals = [
  { id: '1', value: 100, lostReason: 'Price', lostToCompetitor: 'Acme', competitorPrice: 80, ourPrice: 100, daysInPipeline: 60, source: 'Web' },
  { id: '2', value: 300, lostReason: 'Price', lostToCompetitor: 'Acme', competitorPrice: 100, ourPrice: 110, daysInPipeline: 20, source: 'Referral' },
  { id: '3', value: 50, lostReason: 'Timing', lostToCompetitor: '', ourPrice: 50, daysInPipeline: 40, source: 'Web' },
];

describe('analyseLoss', () => {
  it('compares a deal with the other losses', () => {
    expect(analyseLoss(deals[0], deals)).toEqual({
      priceGap: 20,
      priceGapPercent: 25,
      sameReason: { count: 2, value: 400, share: 66.7 },
      sameCompetitor: { count: 2, value: 400, avgPriceGapPercent: 17.5 },
      avgDaysInPipeline: 30,
      slowerThanAverage: true,
      sameSource: 2,
    });
  });

  it('has no price gap or competitor block without the data', () => {
    const a = analyseLoss(deals[2], deals);
    expect(a.priceGap).toBeNull();
    expect(a.sameCompetitor).toBeNull();
  });
});
