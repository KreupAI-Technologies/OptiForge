import {
  estimateStatusAfter,
  outcomeProblem,
  priceVariancePct,
} from '../../src/modules/estimation/services/estimate-outcome';
import { WinLossStatus } from '../../src/modules/estimation/entities/estimate-analytics.entity';
import { CostEstimateStatus } from '../../src/modules/estimation/entities/cost-estimate.entity';

describe('estimate outcome rules', () => {
  it('needs a known outcome', () => {
    expect(outcomeProblem(undefined)).toMatch(/Give the outcome/);
    expect(outcomeProblem({ status: 'Pending' as WinLossStatus })).toMatch(/Give the outcome/);
    expect(outcomeProblem({ status: WinLossStatus.WON })).toBeNull();
    expect(outcomeProblem({ status: WinLossStatus.NO_BID })).toBeNull();
  });

  it('needs a reason for a lost bid', () => {
    expect(outcomeProblem({ status: WinLossStatus.LOST })).toMatch(/reason/);
    expect(outcomeProblem({ status: WinLossStatus.LOST, reason: '  ' })).toMatch(/reason/);
    expect(outcomeProblem({ status: WinLossStatus.LOST, reason: 'Price' })).toBeNull();
  });

  it('refuses negative amounts and bad dates', () => {
    expect(outcomeProblem({ status: WinLossStatus.WON, actualAmount: -1 })).toMatch(/order value/);
    expect(
      outcomeProblem({ status: WinLossStatus.LOST, reason: 'x', competitorPrice: -5 }),
    ).toMatch(/competitor/);
    expect(outcomeProblem({ status: WinLossStatus.WON, decisionDate: 'soon' })).toMatch(
      /YYYY-MM-DD/,
    );
  });

  it('turns a won estimate into an order and puts others back at Approved', () => {
    expect(estimateStatusAfter(WinLossStatus.WON)).toBe(CostEstimateStatus.CONVERTED);
    expect(estimateStatusAfter(WinLossStatus.LOST)).toBe(CostEstimateStatus.APPROVED);
    expect(estimateStatusAfter(WinLossStatus.WITHDRAWN)).toBe(CostEstimateStatus.APPROVED);
  });

  it('measures our price against the competitor', () => {
    expect(priceVariancePct(110, 100)).toBe(10);
    expect(priceVariancePct(90, 100)).toBe(-10);
    expect(priceVariancePct(100, null)).toBeNull();
    expect(priceVariancePct(0, 100)).toBeNull();
  });
});
