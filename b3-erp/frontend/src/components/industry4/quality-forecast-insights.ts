/**
 * Predictive quality metrics from recorded quality forecasts
 * (/production/quality-forecasts): the forecast's historical baseline is
 * the actual series, its forecast periods the prediction. Pure, so the
 * screen and the tests agree. Nothing is generated.
 */
import type { QualityDataPoint, QualityMetric } from './PredictiveQualityCharts';

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const time = (v: unknown): number => {
  const t = new Date(String(v ?? '')).getTime();
  return Number.isFinite(t) ? t : 0;
};

const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 2 };

export interface QualityTargets {
  /** First pass yield target, %. */
  yield: number;
  /** Defect rate ceiling, %. */
  defectRate: number;
}

export const DEFAULT_QUALITY_TARGETS: QualityTargets = { yield: 95, defectRate: 2 };

export interface QualityForecastView {
  forecast: { id: string; number: string; title: string; start: string; end: string; status: string } | null;
  metrics: QualityMetric[];
}

/** The forecast to show: latest active/validated one, else the latest of any status. */
export function pickForecast(forecasts: any[]): any | null {
  const byStart = (a: any, b: any) => time(b.forecastPeriodStart) - time(a.forecastPeriodStart) || time(b.updatedAt) - time(a.updatedAt);
  const live = forecasts.filter((f) => f.status === 'active' || f.status === 'validated').sort(byStart);
  if (live.length) return live[0];
  const rest = forecasts.filter((f) => f.status !== 'expired').sort(byStart);
  return rest[0] ?? forecasts.slice().sort(byStart)[0] ?? null;
}

function series(
  forecast: any,
  actualKey: 'actualYield' | 'actualDefectRate',
  predictedKey: 'predictedYield' | 'predictedDefectRate',
  withInterval: boolean,
  target: number,
): { history: QualityDataPoint[]; ahead: QualityDataPoint[] } {
  const history = (Array.isArray(forecast.historicalBaseline) ? forecast.historicalBaseline : [])
    .map((h: any) => ({ date: String(h.period ?? ''), actual: num(h[actualKey]) }))
    .filter((p: { actual: number | null }) => p.actual != null)
    .map((p: { date: string; actual: number | null }) => ({ date: p.date, actual: p.actual as number, target }));
  const ahead = (Array.isArray(forecast.forecastData) ? forecast.forecastData : [])
    .map((f: any) => {
      const predicted = num(f[predictedKey]);
      if (predicted == null) return null;
      const lower = withInterval ? num(f.confidenceInterval?.lower) : null;
      const upper = withInterval ? num(f.confidenceInterval?.upper) : null;
      return {
        date: String(f.period ?? ''),
        predicted,
        ...(lower != null ? { lowerBound: lower } : {}),
        ...(upper != null ? { upperBound: upper } : {}),
        target,
      } as QualityDataPoint;
    })
    .filter(Boolean) as QualityDataPoint[];
  return { history, ahead };
}

function metric(
  id: string,
  name: string,
  higherIsBetter: boolean,
  target: number,
  data: { history: QualityDataPoint[]; ahead: QualityDataPoint[] },
  confidence: number,
  riskLevel: QualityMetric['riskLevel'],
): QualityMetric | null {
  const { history, ahead } = data;
  if (!history.length && !ahead.length) return null;
  const current = history.length ? (history[history.length - 1].actual as number) : (ahead[0].predicted as number);
  const predicted = ahead.length ? (ahead[ahead.length - 1].predicted as number) : current;
  const delta = predicted - current;
  const threshold = Math.max(Math.abs(current) * 0.02, 0.01);
  const better = higherIsBetter ? delta > threshold : delta < -threshold;
  const worse = higherIsBetter ? delta < -threshold : delta > threshold;
  return {
    id,
    name,
    unit: '%',
    currentValue: current,
    predictedValue: predicted,
    target,
    trend: better ? 'improving' : worse ? 'declining' : 'stable',
    confidence,
    riskLevel,
    historicalData: history,
    forecastData: ahead,
  };
}

/**
 * Yield and defect-rate metrics of the chosen forecast. The confidence
 * interval belongs to the forecast's own type (yield forecasts bound the
 * yield, other types the defect rate).
 */
export function qualityForecastView(forecasts: any[], targets: QualityTargets = DEFAULT_QUALITY_TARGETS): QualityForecastView {
  const f = pickForecast(forecasts);
  if (!f) return { forecast: null, metrics: [] };
  const score = num(f.confidenceScore);
  const confidence = score == null ? 0 : Math.round(score <= 1 ? score * 100 : score);
  const worst = (Array.isArray(f.forecastData) ? f.forecastData : []).reduce(
    (m: number, p: any) => Math.max(m, RISK_RANK[String(p.riskLevel ?? '').toLowerCase()] ?? 0),
    0,
  );
  const riskLevel = (['low', 'medium', 'high'] as const)[worst];
  const yieldFirst = f.forecastType === 'yield';
  const metrics = [
    metric('yield', 'First Pass Yield', true, targets.yield, series(f, 'actualYield', 'predictedYield', yieldFirst, targets.yield), confidence, riskLevel),
    metric('defect', 'Defect Rate', false, targets.defectRate, series(f, 'actualDefectRate', 'predictedDefectRate', !yieldFirst, targets.defectRate), confidence, riskLevel),
  ].filter(Boolean) as QualityMetric[];
  if (yieldFirst === false) metrics.reverse();
  return {
    forecast: {
      id: String(f.id),
      number: String(f.forecastNumber ?? ''),
      title: String(f.title ?? ''),
      start: String(f.forecastPeriodStart ?? '').slice(0, 10),
      end: String(f.forecastPeriodEnd ?? '').slice(0, 10),
      status: String(f.status ?? ''),
    },
    metrics,
  };
}
