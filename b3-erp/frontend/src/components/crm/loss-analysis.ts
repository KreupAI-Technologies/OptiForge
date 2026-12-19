/** Puts one lost deal next to the other lost deals: same reason, same competitor, price gap. */
export interface LostDeal {
  id: string;
  value: number;
  lostReason: string;
  lostToCompetitor: string;
  competitorPrice?: number;
  ourPrice: number;
  daysInPipeline: number;
  source: string;
}

export interface LossAnalysis {
  priceGap: number | null;
  priceGapPercent: number | null;
  sameReason: { count: number; value: number; share: number };
  sameCompetitor: { count: number; value: number; avgPriceGapPercent: number | null } | null;
  avgDaysInPipeline: number | null;
  slowerThanAverage: boolean | null;
  sameSource: number;
}

const pct = (n: number) => Math.round(n * 10) / 10;

export function analyseLoss(deal: LostDeal, all: LostDeal[]): LossAnalysis {
  const others = all.filter((d) => d.id !== deal.id);
  const gap = deal.competitorPrice != null && deal.competitorPrice > 0 ? deal.ourPrice - deal.competitorPrice : null;
  const sameReason = all.filter((d) => d.lostReason === deal.lostReason);
  const competitor = deal.lostToCompetitor?.trim();
  const sameCompetitor = competitor ? all.filter((d) => d.lostToCompetitor?.trim() === competitor) : [];
  const gaps = sameCompetitor
    .filter((d) => d.competitorPrice != null && d.competitorPrice > 0)
    .map((d) => ((d.ourPrice - (d.competitorPrice as number)) / (d.competitorPrice as number)) * 100);
  const avgDays = others.length ? others.reduce((s, d) => s + d.daysInPipeline, 0) / others.length : null;
  return {
    priceGap: gap,
    priceGapPercent: gap !== null ? pct((gap / (deal.competitorPrice as number)) * 100) : null,
    sameReason: {
      count: sameReason.length,
      value: sameReason.reduce((s, d) => s + d.value, 0),
      share: all.length ? pct((sameReason.length / all.length) * 100) : 0,
    },
    sameCompetitor: competitor
      ? {
          count: sameCompetitor.length,
          value: sameCompetitor.reduce((s, d) => s + d.value, 0),
          avgPriceGapPercent: gaps.length ? pct(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null,
        }
      : null,
    avgDaysInPipeline: avgDays === null ? null : Math.round(avgDays),
    slowerThanAverage: avgDays === null ? null : deal.daysInPipeline > avgDays,
    sameSource: all.filter((d) => d.source === deal.source).length,
  };
}
