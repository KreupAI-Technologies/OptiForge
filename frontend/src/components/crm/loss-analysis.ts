/** Puts one lost deal next to the other lost deals: same reason, same competitor, time in the pipeline. */
export interface LostDeal {
  id: string;
  value: number;
  lossReason: string;
  competitor: string;
  daysToClose: number | null;
  source: string;
}

export interface LossAnalysis {
  sameReason: { count: number; value: number; share: number };
  sameCompetitor: { count: number; value: number } | null;
  avgDaysInPipeline: number | null;
  sameSource: number;
}

const total = (deals: LostDeal[]) => deals.reduce((s, d) => s + d.value, 0);

export function analyseLoss(deal: LostDeal, all: LostDeal[]): LossAnalysis {
  const sameReason = all.filter((d) => d.lossReason === deal.lossReason);
  const competitor = deal.competitor?.trim();
  const sameCompetitor = competitor ? all.filter((d) => d.competitor?.trim() === competitor) : [];
  const days = all.filter((d) => d.id !== deal.id && d.daysToClose !== null).map((d) => d.daysToClose as number);
  return {
    sameReason: {
      count: sameReason.length,
      value: total(sameReason),
      share: all.length ? Math.round((sameReason.length / all.length) * 1000) / 10 : 0,
    },
    sameCompetitor: competitor ? { count: sameCompetitor.length, value: total(sameCompetitor) } : null,
    avgDaysInPipeline: days.length ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : null,
    sameSource: all.filter((d) => d.source === deal.source).length,
  };
}
