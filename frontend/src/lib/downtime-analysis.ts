import type { QuickAnalysisData } from '@/components/production/downtime/DowntimeAnalysisModals';

interface Stoppage {
  equipment: string;
  category: string;
  /** Minutes. */
  duration: number;
}

const hours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

const label = (category: string) =>
  category
    .split(/[-_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** Total minutes and count per value of `key`, longest first. */
function rank(events: Stoppage[], key: 'equipment' | 'category') {
  const totals = new Map<string, { minutes: number; count: number }>();
  for (const e of events) {
    const t = totals.get(e[key]) ?? { minutes: 0, count: 0 };
    totals.set(e[key], { minutes: t.minutes + (Number(e.duration) || 0), count: t.count + 1 });
  }
  return [...totals].map(([name, t]) => ({ name, ...t })).sort((a, b) => b.minutes - a.minutes);
}

/** The quick analysis of the downtime records on screen. */
export function analyseDowntime(events: Stoppage[]): QuickAnalysisData {
  const total = events.reduce((sum, e) => sum + (Number(e.duration) || 0), 0);
  const share = (minutes: number) => (total ? (minutes / total) * 100 : 0);
  const equipment = rank(events, 'equipment').filter((e) => e.name);
  const categories = rank(events, 'category');
  const recommendations: QuickAnalysisData['recommendations'] = [];
  if (equipment[0]?.minutes)
    recommendations.push({
      text: `Look at ${equipment[0].name} first: ${Math.round(share(equipment[0].minutes))}% of the recorded downtime`,
      priority: 'high',
    });
  if (categories[0]?.minutes)
    recommendations.push({
      text: `${label(categories[0].name)} is the largest cause, with ${hours(categories[0].minutes)} hours over ${categories[0].count} event(s)`,
      priority: 'medium',
    });
  return {
    period: 'All records',
    summary: { totalDowntime: hours(total), totalEvents: events.length },
    topEquipment: equipment.slice(0, 5).map((e, i) => ({
      rank: i + 1,
      equipment: e.name,
      downtimeHours: hours(e.minutes),
      eventCount: e.count,
      severity: share(e.minutes) >= 30 ? 'critical' : share(e.minutes) >= 15 ? 'high' : 'medium',
    })),
    topCategories: categories.slice(0, 5).map((c) => ({
      category: label(c.name),
      percentage: Math.round(share(c.minutes) * 10) / 10,
      hours: hours(c.minutes),
      count: c.count,
    })),
    recommendations,
  };
}
