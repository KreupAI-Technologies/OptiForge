'use client';

import { dateText, dateTimeText } from '@/lib/date-text';
import React from 'react';
import type { ReportRunResult } from '@/services/crm.service';

const label = (column: string) => {
  const [fn, field] = column.split(':');
  const names: Record<string, string> = { count: 'Count', sum: 'Sum of', avg: 'Average', min: 'Min', max: 'Max' };
  if (fn === 'count' && !field) return 'Count';
  if (names[fn] && field) return `${names[fn]} ${field}`;
  return field === 'month' ? `${fn} (month)` : column;
};

/** Result of a saved-report run: a table with a bar for the first metric. */
export function ReportResultTable({ result }: { result: ReportRunResult }) {
  const metricCol = (result.columns ?? []).find((c) => c === 'count' || /^(sum|avg|min|max):/.test(c));
  const max = Math.max(1, ...result.rows.map((r) => Number(metricCol ? r[metricCol] : 0) || 0));
  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500">
        {result.totalRecords} matching record(s) · generated {dateTimeText(result.generatedAt)}
        {result.from && ` · from ${dateText(result.from)}`}
        {result.to && ` to ${dateText(result.to)}`}
      </p>
      {(result.rows ?? []).length === 0 ? (
        <p className="text-sm text-gray-500">No records match this report.</p>
      ) : (
        <div className="overflow-x-auto border border-gray-200 rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {(result.columns ?? []).map((c) => (
                  <th key={c} className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap">
                    {label(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(result.rows ?? []).map((row, i) => (
                <tr key={i} className="border-t border-gray-100">
                  {(result.columns ?? []).map((c) => (
                    <td key={c} className="px-3 py-2 whitespace-nowrap">
                      {c === metricCol ? (
                        <div className="flex items-center gap-2">
                          <div className="h-2 bg-blue-500 rounded" style={{ width: `${Math.max(2, ((Number(row[c]) || 0) / max) * 120)}px` }} />
                          <span>{row[c] ?? '—'}</span>
                        </div>
                      ) : (
                        String(row[c] ?? '—')
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export const reportColumnLabel = label;
