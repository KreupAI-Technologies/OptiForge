import { forecast, monthLabels, zFor } from '../../../src/modules/production/services/forecasting';

describe('forecasting', () => {
  const labels = monthLabels(new Date(Date.UTC(2027, 0, 1)), 3);

  it('labels months from the start date', () => {
    expect(labels).toEqual(['2027-01', '2027-02', '2027-03']);
    expect(monthLabels(new Date(Date.UTC(2026, 10, 15)), 3)).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
  });

  it('interpolates normal quantiles', () => {
    expect(zFor(95)).toBeCloseTo(1.96, 3);
    expect(zFor(90)).toBeCloseTo(1.6449, 3);
    expect(zFor(200)).toBeCloseTo(2.5758, 3);
  });

  it('moving average projects the last three months, with a band from in-sample error', () => {
    const f = forecast('moving_average', [10, 20, 30, 40, 50, 60], labels, 95);
    expect(f.points.map((p) => p.forecast)).toEqual([50, 50, 50]);
    // one-step errors: 40-20, 50-30, 60-40 = 20 each, so RMSE 20
    expect(f.accuracy?.rmse).toBe(20);
    expect(f.points[0].upperBound).toBeCloseTo(50 + 1.96 * 20, 1);
    expect(f.points[1].upperBound).toBeGreaterThan(f.points[0].upperBound);
  });

  it('regression follows a linear trend exactly', () => {
    const f = forecast('regression', [10, 20, 30, 40, 50, 60], labels, 95);
    expect(f.points.map((p) => p.forecast)).toEqual([70, 80, 90]);
    expect(f.accuracy?.rmse).toBe(0);
    expect(f.accuracy?.mape).toBe(0);
  });

  it('exponential smoothing on a flat series stays flat', () => {
    const f = forecast('exponential_smoothing', [100, 100, 100, 100], labels, 95);
    expect(f.points.every((p) => p.forecast === 100 && p.lowerBound === 100)).toBe(true);
  });

  it('seasonal recovers a repeating yearly pattern', () => {
    const year = [50, 60, 80, 100, 120, 150, 150, 120, 100, 80, 60, 50];
    const f = forecast('seasonal', [...year, ...year], labels, 95);
    expect(f.points.map((p) => Math.round(p.forecast))).toEqual([50, 60, 80]);
    expect(f.seasonalFactors).toHaveLength(12);
  });

  it('seasonal backtest uses no future months', () => {
    const year = [50, 60, 80, 100, 120, 150, 150, 120, 100, 80, 60, 50];
    const h = [...year, ...year.map((v) => v * 1.1)];
    const changed = [...h.slice(0, 23), h[23] + 120];
    const a = forecast('seasonal', h, labels, 95).accuracy!;
    const b = forecast('seasonal', changed, labels, 95).accuracy!;
    // Only the last month's own error moves (every earlier fit ignores it):
    // the mean error over the 12 backtested months shifts by 120 / 12.
    expect(b.periodsAnalyzed).toBe(12);
    expect(b.bias - a.bias).toBeCloseTo(10, 1);
  });

  it('refuses a method without enough history, and never forecasts below zero', () => {
    expect(() => forecast('seasonal', Array(12).fill(5), labels, 95)).toThrow(/24 months/);
    const f = forecast('regression', [60, 40, 20, 0], labels, 95);
    expect(f.points.every((p) => p.forecast >= 0 && p.lowerBound >= 0)).toBe(true);
  });

  it('is deterministic', () => {
    const h = [5, 9, 7, 11, 8, 12, 10];
    expect(forecast('exponential_smoothing', h, labels, 90)).toEqual(
      forecast('exponential_smoothing', h, labels, 90),
    );
  });
});
