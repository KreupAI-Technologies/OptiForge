import apiClient from '@/lib/api-client';

/**
 * Upcoming HR dates for the HR dashboard: holidays, scheduled trainings and
 * performance-review cycle windows, soonest first.
 */
export interface UpcomingHrEvent {
  title: string;
  date: string;
  type: 'holiday' | 'training' | 'review';
}

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const rows = (data: any): any[] => (Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);

export function upcomingHrEvents(
  holidays: any[],
  trainings: any[],
  cycles: any[],
  today = new Date().toISOString().slice(0, 10),
  limit = 8,
): UpcomingHrEvent[] {
  const out: UpcomingHrEvent[] = [
    ...holidays.map((h) => ({ title: h.name, date: day(h.date), type: 'holiday' as const })),
    ...trainings
      .filter((t) => !['cancelled', 'completed'].includes(String(t.status ?? '').toLowerCase()))
      .map((t) => ({ title: `Training: ${t.title}`, date: day(t.startDate), type: 'training' as const })),
    ...cycles.flatMap((c) =>
      [
        [c.selfAppraisalStart, 'self appraisal opens'],
        [c.managerReviewStart, 'manager reviews open'],
        [c.endDate, 'closes'],
      ].map(([d, what]) => ({ title: `${c.cycleName}: ${what}`, date: day(d), type: 'review' as const })),
    ),
  ];
  return out
    .filter((e) => e.title && e.date && e.date >= today)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    .slice(0, limit);
}

export async function fetchUpcomingHrEvents(): Promise<UpcomingHrEvent[]> {
  const get = (url: string) => apiClient.get(url).then((r) => rows(r.data)).catch(() => []);
  const [holidays, trainings, cycles] = await Promise.all([
    get('/hr/holidays'),
    get('/hr/training-schedules'),
    get('/hr/review-cycles'),
  ]);
  return upcomingHrEvents(holidays, trainings, cycles);
}
