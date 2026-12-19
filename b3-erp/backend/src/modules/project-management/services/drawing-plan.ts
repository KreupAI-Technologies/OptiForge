/**
 * Production-drawing duration: base working days by complexity, scaled by
 * the number of designers against a two-designer baseline, then laid out on
 * working days (Mon-Fri) from the start day.
 */
export type DrawingComplexity = 'Low' | 'Medium' | 'High' | 'Complex';

const BASE_DAYS: Record<DrawingComplexity, number> = { Low: 3, Medium: 5, High: 10, Complex: 18 };

export function drawingPlanDates(
  complexity: DrawingComplexity,
  resources: number,
  startDate: string,
): { estimatedDays: number; completionDate: string } {
  const designers = Math.max(1, Math.floor(resources));
  const estimatedDays = Math.max(1, Math.ceil(BASE_DAYS[complexity] * (2 / designers)));
  const [y, m, d] = startDate.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1, d));
  let added = 0;
  while (added < estimatedDays) {
    end.setUTCDate(end.getUTCDate() + 1);
    const day = end.getUTCDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  return { estimatedDays, completionDate: end.toISOString().slice(0, 10) };
}
