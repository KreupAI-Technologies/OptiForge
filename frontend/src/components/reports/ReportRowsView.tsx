'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ReportDetailPage } from '@/components/reports/ReportDetailPage';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchReportRows } from '@/services/reports-management.service';
import { toCsv } from '@/lib/csv';

/**
 * Report drill-down list over a live row dataset
 * (`GET reports/datasets/:reportKey/rows`). The backend shapes the rows; this
 * view only filters them by URL parameters, formats the columns and links
 * each row to its record.
 */

export type ReportRow = Record<string, unknown>;

export type ColumnKind = 'text' | 'money' | 'number' | 'percent' | 'date' | 'status';

export interface ReportColumn {
  key: string;
  label: string;
  kind?: ColumnKind;
  /** Optional suffix column (e.g. the unit next to a quantity). */
  suffixKey?: string;
}

export interface ReportRowsViewProps {
  reportKey: string;
  /** Page title; receives the active filter values. */
  title: string | ((filters: Record<string, string>) => string);
  description?: string;
  parent: { label: string; href: string };
  module: string;
  listTitle: string;
  columns: ReportColumn[];
  /**
   * URL parameters that filter rows: `{ param: rowKey }`. A row is kept when
   * its value equals the parameter (case-insensitive); `All` or an empty
   * parameter keeps every row.
   */
  filters?: Record<string, string>;
  href?: (row: ReportRow) => string | null | undefined;
  emptyText?: string;
}

const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const qty = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export function formatCell(value: unknown, kind: ColumnKind = 'text'): string {
  if (value === null || value === undefined || value === '') return '—';
  switch (kind) {
    case 'money':
      return `₹${money.format(Number(value))}`;
    case 'number':
      return qty.format(Number(value));
    case 'percent':
      return `${qty.format(Number(value))}%`;
    case 'date':
      return String(value).slice(0, 10);
    default:
      return String(value);
  }
}

export function filterRows(
  rows: ReportRow[],
  filters: Record<string, string>,
  values: Record<string, string>
): ReportRow[] {
  const active = Object.entries(filters).filter(([param]) => {
    const v = values[param];
    return v && v.toLowerCase() !== 'all';
  });
  if (active.length === 0) return rows;
  return rows.filter((row) =>
    active.every(([param, key]) => {
      const want = values[param].toLowerCase();
      const have = row[key];
      return Array.isArray(have)
        ? have.some((v) => String(v).toLowerCase() === want)
        : String(have ?? '').toLowerCase() === want;
    })
  );
}

const GOOD = [
  'completed',
  'closed',
  'delivered',
  'paid',
  'approved',
  'passed',
  'in stock',
  'active',
  'present',
  'available',
  'received',
  'on track',
];
const WARN = [
  'pending',
  'low stock',
  'in progress',
  'open',
  'draft',
  'late',
  'on leave',
  'submitted',
  'partial',
  'at risk',
  'maintenance',
];
const BAD = [
  'out of stock',
  'overdue',
  'rejected',
  'cancelled',
  'failed',
  'absent',
  'critical',
  'delayed',
  'over budget',
  'inactive',
];

function badgeClass(status: string): string {
  const s = status.toLowerCase();
  if (BAD.includes(s)) return 'bg-red-100 text-red-800';
  if (WARN.includes(s)) return 'bg-orange-100 text-orange-800';
  if (GOOD.includes(s)) return 'bg-green-100 text-green-800';
  return 'bg-blue-100 text-blue-800';
}

const numeric = (kind?: ColumnKind) => kind === 'money' || kind === 'number' || kind === 'percent';

export function ReportRowsView(props: ReportRowsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = props.filters ?? {};
  const values = useMemo(() => {
    const out: Record<string, string> = {};
    for (const param of Object.keys(filters)) {
      const v = searchParams.get(param);
      if (v) out[param] = v;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const [rows, setRows] = useState<ReportRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    fetchReportRows<ReportRow>(props.reportKey)
      .then((r) => !cancelled && setRows(r))
      .catch((e) => {
        if (cancelled) return;
        setRows([]);
        setLoadError(e instanceof Error ? e.message : 'Failed to load report');
      })
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [props.reportKey]);

  const shown = useMemo(() => filterRows(rows, filters, values), [rows, filters, values]);
  const title = typeof props.title === 'function' ? props.title(values) : props.title;
  const filterLabel = Object.values(values)
    .filter((v) => v.toLowerCase() !== 'all')
    .join(', ');

  const exportCsv = () => {
    const header = (props.columns ?? []).map((c) => c.label);
    const body = shown.map((r) => (props.columns ?? []).map((c) => r[c.key] ?? ''));
    const blob = new Blob([toCsv([header, ...body])], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^\w-]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const span = (props.columns ?? []).length;
  return (
    <ReportDetailPage
      title={title}
      description={props.description}
      breadcrumbs={[
        { label: 'Reports', href: '/reports' },
        { label: props.module, href: '/reports' },
        { label: props.parent.label, href: props.parent.href },
        { label: filterLabel || props.listTitle },
      ]}
      onExport={shown.length > 0 ? exportCsv : undefined}
    >
      <Card>
        <CardHeader>
          <CardTitle>
            {props.listTitle}
            {!isLoading && !loadError && (
              <span className="ml-2 text-sm font-normal text-gray-500">({shown.length})</span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {(props.columns ?? []).map((c) => (
                  <th
                    key={c.key}
                    className={`px-3 py-2 text-xs font-medium text-gray-500 uppercase tracking-wider ${numeric(c.kind) ? 'text-right' : 'text-left'}`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {isLoading && (
                <tr>
                  <td colSpan={span} className="px-3 py-6 text-center text-sm text-gray-500">
                    Loading…
                  </td>
                </tr>
              )}
              {!isLoading && loadError && (
                <tr>
                  <td colSpan={span} className="px-3 py-6 text-center text-sm text-red-600">
                    {loadError}
                  </td>
                </tr>
              )}
              {!isLoading && !loadError && shown.length === 0 && (
                <tr>
                  <td colSpan={span} className="px-3 py-6 text-center text-sm text-gray-500">
                    {props.emptyText ?? 'Nothing to show for this selection.'}
                  </td>
                </tr>
              )}
              {!isLoading &&
                !loadError &&
                shown.map((row, i) => {
                  const link = props.href?.(row);
                  return (
                    <ClickableTableRow
                      key={String(row.id ?? i)}
                      onClick={link ? () => router.push(link) : undefined}
                    >
                      {(props.columns ?? []).map((c, ci) => (
                        <td
                          key={c.key}
                          className={`px-3 py-2 whitespace-nowrap text-sm ${numeric(c.kind) ? 'text-right font-medium' : ''} ${ci === 0 && link ? 'text-blue-600 font-medium' : 'text-gray-900'}`}
                        >
                          {c.kind === 'status' && row[c.key] ? (
                            <span
                              className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${badgeClass(String(row[c.key]))}`}
                            >
                              {String(row[c.key])}
                            </span>
                          ) : (
                            <>
                              {formatCell(row[c.key], c.kind)}
                              {c.suffixKey && row[c.suffixKey]
                                ? ` ${String(row[c.suffixKey])}`
                                : ''}
                            </>
                          )}
                        </td>
                      ))}
                    </ClickableTableRow>
                  );
                })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </ReportDetailPage>
  );
}
