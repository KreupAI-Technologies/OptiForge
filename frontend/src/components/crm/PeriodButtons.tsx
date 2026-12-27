'use client';

import { Button } from '@/components/ui/button';

export type AnalysisPeriod = 'week' | 'month' | 'quarter' | 'year' | 'all';

const PERIODS: Array<[AnalysisPeriod, string]> = [
  ['week', 'Week'],
  ['month', 'Month'],
  ['quarter', 'Quarter'],
  ['year', 'Year'],
  ['all', 'All time'],
];

/** The period selector of the CRM analysis screens; the server filters by it. */
export function PeriodButtons({
  value,
  onChange,
}: {
  value: AnalysisPeriod;
  onChange: (period: AnalysisPeriod) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {PERIODS.map(([key, label]) => (
        <Button
          key={key}
          size="sm"
          variant={value === key ? 'default' : 'outline'}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
