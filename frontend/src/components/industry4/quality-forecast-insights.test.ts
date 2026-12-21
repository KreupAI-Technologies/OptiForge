import { pickForecast, qualityForecastView } from './quality-forecast-insights';

const forecast = {
  id: 'f2',
  forecastNumber: 'QF-2',
  title: 'Line 1 defects',
  forecastType: 'defect_rate',
  status: 'active',
  forecastPeriodStart: '2026-12-01',
  forecastPeriodEnd: '2026-12-31',
  confidenceScore: 0.82,
  historicalBaseline: [
    { period: 'W45', actualDefectRate: 1.5, actualYield: 97 },
    { period: 'W46', actualDefectRate: 1.8, actualYield: 96.5 },
  ],
  forecastData: [
    { period: 'W47', predictedDefectRate: 2.0, predictedYield: 96.4, confidenceInterval: { lower: 1.7, upper: 2.4 }, riskLevel: 'medium' },
    { period: 'W48', predictedDefectRate: 2.3, predictedYield: 96.4, confidenceInterval: { lower: 1.8, upper: 2.9 }, riskLevel: 'high' },
  ],
};

describe('quality forecast insights', () => {
  it('picks the latest active or validated forecast, else the latest non-expired one', () => {
    expect(pickForecast([{ id: 'a', status: 'draft', forecastPeriodStart: '2026-12-20' }, { ...forecast }])!.id).toBe('f2');
    expect(pickForecast([{ id: 'a', status: 'draft', forecastPeriodStart: '2026-12-20' }, { id: 'b', status: 'expired', forecastPeriodStart: '2026-12-25' }])!.id).toBe('a');
    expect(pickForecast([])).toBeNull();
  });

  it('defect rate and yield from baseline and forecast periods; interval on the forecast type', () => {
    const v = qualityForecastView([forecast], { yield: 95, defectRate: 2 });
    expect(v.forecast).toMatchObject({ number: 'QF-2', start: '2026-12-01', status: 'active' });
    const [defect, yieldM] = v.metrics;
    expect(defect).toMatchObject({ id: 'defect', currentValue: 1.8, predictedValue: 2.3, trend: 'declining', confidence: 82, riskLevel: 'high', target: 2 });
    expect(defect.historicalData.map((p) => p.actual)).toEqual([1.5, 1.8]);
    expect(defect.forecastData[1]).toMatchObject({ predicted: 2.3, lowerBound: 1.8, upperBound: 2.9 });
    expect(yieldM).toMatchObject({ id: 'yield', currentValue: 96.5, predictedValue: 96.4, trend: 'stable' });
    expect(yieldM.forecastData[0].upperBound).toBeUndefined();
    expect(qualityForecastView([])).toEqual({ forecast: null, metrics: [] });
  });
});
