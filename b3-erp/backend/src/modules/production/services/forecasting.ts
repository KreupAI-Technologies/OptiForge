/**
 * Plain statistical forecasting over a monthly demand series. Deterministic:
 * the same history always gives the same forecast. Used by demand plans.
 */

export type StatMethod = 'moving_average' | 'exponential_smoothing' | 'regression' | 'seasonal';

export interface ForecastPoint {
  period: string;
  forecast: number;
  lowerBound: number;
  upperBound: number;
}

export interface FitResult {
  method: StatMethod;
  points: ForecastPoint[];
  /** In-sample one-step-ahead accuracy; null when too little history to judge. */
  accuracy: { mape: number | null; bias: number; rmse: number; periodsAnalyzed: number } | null;
  seasonalFactors: number[] | null;
}

export const MIN_HISTORY: Record<StatMethod, number> = {
  moving_average: 3,
  exponential_smoothing: 3,
  regression: 4,
  seasonal: 24,
};

const MA_WINDOW = 3;
const ALPHA = 0.3;
const SEASON = 12;

/** Two-sided normal quantile for a confidence level in percent (80–99). */
export function zFor(confidencePercent: number): number {
  const table: Array<[number, number]> = [
    [80, 1.2816],
    [85, 1.4395],
    [90, 1.6449],
    [95, 1.96],
    [98, 2.3263],
    [99, 2.5758],
  ];
  const c = Math.min(99, Math.max(80, Number(confidencePercent) || 95));
  for (let i = 1; i < table.length; i++) {
    const [c0, z0] = table[i - 1];
    const [c1, z1] = table[i];
    if (c <= c1) {
      return z0 + ((c - c0) / (c1 - c0)) * (z1 - z0);
    }
  }
  return 2.5758;
}

/**
 * Fits `method` to `history` (oldest first) and projects `periods` ahead.
 * Bounds are forecast ± z·σ, where σ is the RMSE of the in-sample one-step
 * forecasts, widened by √h for the h-th period ahead. Forecasts are not negative.
 */
export function forecast(
  method: StatMethod,
  history: number[],
  periodLabels: string[],
  confidencePercent: number,
): FitResult {
  if (history.length < MIN_HISTORY[method]) {
    throw new Error(
      `${method} needs at least ${MIN_HISTORY[method]} months of history; have ${history.length}`,
    );
  }
  const h = periodLabels.length;
  let fitted: Array<number | null>;
  let ahead: number[];
  let seasonalFactors: number[] | null = null;

  switch (method) {
    case 'moving_average': {
      fitted = history.map((_, i) =>
        i < MA_WINDOW ? null : mean(history.slice(i - MA_WINDOW, i)),
      );
      const level = mean(history.slice(-MA_WINDOW));
      ahead = Array(h).fill(level);
      break;
    }
    case 'exponential_smoothing': {
      let level = history[0];
      fitted = [null];
      for (let i = 1; i < history.length; i++) {
        fitted.push(level);
        level = ALPHA * history[i] + (1 - ALPHA) * level;
      }
      ahead = Array(h).fill(level);
      break;
    }
    case 'regression': {
      // One-step fits use only the data before each point.
      fitted = history.map((_, i) => (i < 3 ? null : lineAt(history.slice(0, i), i)));
      ahead = Array.from({ length: h }, (_, k) => lineAt(history, history.length + k));
      break;
    }
    case 'seasonal': {
      // Classical multiplicative decomposition: seasonal index per month of
      // the cycle from the de-meaned years, linear trend on the
      // de-seasonalised series.
      const n = history.length;
      seasonalFactors = seasonalIndex(history);
      const deseason = deseasonalise(history, seasonalFactors);
      // Backtest: each one-step fit re-estimates the decomposition from the
      // data before that point only, so no future month leaks into the
      // accuracy or the RMSE behind the confidence band.
      fitted = history.map((_, i) => {
        if (i < SEASON) {
          return null;
        }
        const prefix = history.slice(0, i);
        const factors = seasonalIndex(prefix);
        return lineAt(deseasonalise(prefix, factors), i) * factors[i % SEASON];
      });
      ahead = Array.from(
        { length: h },
        (_, k) => lineAt(deseason, n + k) * seasonalFactors![(n + k) % SEASON],
      );
      break;
    }
  }

  const pairs = fitted
    .map((f, i) => (f === null ? null : { f, a: history[i] }))
    .filter((p): p is { f: number; a: number } => p !== null);
  const errors = pairs.map((p) => p.a - p.f);
  const rmse = errors.length ? Math.sqrt(mean(errors.map((e) => e * e))) : 0;
  const pctErrors = pairs.filter((p) => p.a !== 0).map((p) => Math.abs((p.a - p.f) / p.a) * 100);
  const accuracy = errors.length
    ? {
        mape: pctErrors.length ? round(mean(pctErrors), 2) : null,
        bias: round(mean(errors), 2),
        rmse: round(rmse, 2),
        periodsAnalyzed: errors.length,
      }
    : null;

  const z = zFor(confidencePercent);
  const points = ahead.map((v, k) => {
    const f = Math.max(0, v);
    const band = z * rmse * Math.sqrt(k + 1);
    return {
      period: periodLabels[k],
      forecast: round(f, 2),
      lowerBound: round(Math.max(0, f - band), 2),
      upperBound: round(f + band, 2),
    };
  });
  return { method, points, accuracy, seasonalFactors };
}

/** Multiplicative seasonal index per month of the cycle, normalised to mean 1. */
function seasonalIndex(series: number[]): number[] {
  const n = series.length;
  const idx = Array.from({ length: SEASON }, (_, m) => {
    const ratios: number[] = [];
    for (let i = m; i < n; i += SEASON) {
      const yearStart = i - (i % SEASON);
      const year = series.slice(yearStart, Math.min(n, yearStart + SEASON));
      const avg = mean(year);
      if (avg > 0 && year.length === SEASON) {
        ratios.push(series[i] / avg);
      }
    }
    return ratios.length ? mean(ratios) : 1;
  });
  const norm = mean(idx) || 1;
  return idx.map((v) => round(v / norm, 4));
}

function deseasonalise(series: number[], factors: number[]): number[] {
  return series.map((v, i) => v / (factors[i % SEASON] || 1));
}

function lineAt(series: number[], x: number): number {
  const n = series.length;
  const xs = series.map((_, i) => i);
  const mx = mean(xs);
  const my = mean(series);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (series[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = den ? num / den : 0;
  return my + slope * (x - mx);
}

function mean(v: number[]): number {
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

function round(v: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
}

/** `YYYY-MM` labels for `count` months starting at `from`. */
export function monthLabels(from: Date, count: number): string[] {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth();
  return Array.from({ length: count }, (_, k) => {
    const d = new Date(Date.UTC(y, m + k, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}
