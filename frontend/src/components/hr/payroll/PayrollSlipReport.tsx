'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer, RefreshCw } from 'lucide-react';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { apiError, PayrollRunsService, SalarySlip } from '@/services/payroll-runs.service';
import { inr, monthName, printPayslips } from './payslip-print';

export type SlipReportKind =
  | 'register'
  | 'pf'
  | 'esi'
  | 'pt'
  | 'tds'
  | 'bank'
  | 'dept-cost'
  | 'payslips';

const n = (v: unknown) => Number(v) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;
const PF_CEILING = 15000;
const basicOf = (s: SalarySlip) =>
  n((s.earnings ?? []).find((e) => /basic/i.test(e.component))?.amount ?? n(s.grossSalary) / 2);

interface Column {
  key: string;
  label: string;
  money?: boolean;
}

interface Built {
  columns: Column[];
  rows: Record<string, string | number>[];
}

/** Rows of a report, computed from the month's salary slips. */
export function buildSlipReport(kind: SlipReportKind, slips: SalarySlip[]): Built {
  const emp = (s: SalarySlip) => ({ code: s.employeeCode, name: s.employeeName, department: s.department || '—' });
  const empCols: Column[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Employee' },
    { key: 'department', label: 'Department' },
  ];
  switch (kind) {
    case 'register':
    case 'payslips':
      return {
        columns: [
          ...empCols,
          { key: 'paidDays', label: 'Paid days' },
          { key: 'gross', label: 'Gross', money: true },
          { key: 'pf', label: 'PF', money: true },
          { key: 'esi', label: 'ESI', money: true },
          { key: 'pt', label: 'PT', money: true },
          { key: 'tds', label: 'TDS', money: true },
          { key: 'deductions', label: 'Deductions', money: true },
          { key: 'net', label: 'Net pay', money: true },
          { key: 'status', label: 'Status' },
        ],
        rows: slips.map((s) => ({
          ...emp(s),
          paidDays: s.paidDays,
          gross: n(s.grossSalary),
          pf: n(s.pfEmployeeContribution),
          esi: n(s.esiEmployeeContribution),
          pt: n(s.professionalTax),
          tds: n(s.tds),
          deductions: n(s.totalDeductions),
          net: n(s.netSalary),
          status: s.status,
        })),
      };
    case 'pf':
      return {
        columns: [
          ...empCols,
          { key: 'uan', label: 'UAN / PF no.' },
          { key: 'wage', label: 'EPF wage', money: true },
          { key: 'employee', label: 'Employee 12%', money: true },
          { key: 'eps', label: 'Employer EPS 8.33%', money: true },
          { key: 'epf', label: 'Employer EPF 3.67%', money: true },
          { key: 'total', label: 'Total', money: true },
        ],
        rows: slips
          .filter((s) => n(s.pfEmployeeContribution) > 0)
          .map((s) => {
            const wage = Math.min(basicOf(s), PF_CEILING);
            const employer = n(s.pfEmployerContribution);
            const eps = r2(Math.min(wage * 0.0833, 1250));
            return {
              ...emp(s),
              uan: s.pfNumber || '—',
              wage,
              employee: n(s.pfEmployeeContribution),
              eps,
              epf: r2(employer - eps),
              total: r2(n(s.pfEmployeeContribution) + employer),
            };
          }),
      };
    case 'esi':
      return {
        columns: [
          ...empCols,
          { key: 'esiNo', label: 'ESI no.' },
          { key: 'wage', label: 'ESI wage', money: true },
          { key: 'employee', label: 'Employee 0.75%', money: true },
          { key: 'employer', label: 'Employer 3.25%', money: true },
          { key: 'total', label: 'Total', money: true },
        ],
        rows: slips
          .filter((s) => n(s.esiEmployeeContribution) > 0 || n(s.esiEmployerContribution) > 0)
          .map((s) => ({
            ...emp(s),
            esiNo: s.esiNumber || '—',
            wage: n(s.grossSalary),
            employee: n(s.esiEmployeeContribution),
            employer: n(s.esiEmployerContribution),
            total: r2(n(s.esiEmployeeContribution) + n(s.esiEmployerContribution)),
          })),
      };
    case 'pt':
      return {
        columns: [...empCols, { key: 'gross', label: 'Gross', money: true }, { key: 'pt', label: 'Professional tax', money: true }],
        rows: slips.filter((s) => n(s.professionalTax) > 0).map((s) => ({ ...emp(s), gross: n(s.grossSalary), pt: n(s.professionalTax) })),
      };
    case 'tds':
      return {
        columns: [
          ...empCols,
          { key: 'pan', label: 'PAN' },
          { key: 'gross', label: 'Gross', money: true },
          { key: 'annual', label: 'Annualised gross', money: true },
          { key: 'tds', label: 'TDS this month', money: true },
        ],
        rows: slips.map((s) => ({
          ...emp(s),
          pan: s.panNumber || '—',
          gross: n(s.grossSalary),
          annual: r2(n(s.grossSalary) * 12),
          tds: n(s.tds),
        })),
      };
    case 'bank':
      return {
        columns: [
          ...empCols,
          { key: 'account', label: 'Bank account' },
          { key: 'mode', label: 'Mode' },
          { key: 'net', label: 'Net pay', money: true },
          { key: 'reference', label: 'Payment reference' },
          { key: 'status', label: 'Status' },
        ],
        rows: slips.map((s) => ({
          ...emp(s),
          account: s.bankAccount || '—',
          mode: s.paymentMode || 'Bank Transfer',
          net: n(s.netSalary),
          reference: s.paymentReferenceNumber || '—',
          status: s.status,
        })),
      };
    case 'dept-cost': {
      const by = new Map<string, { department: string; headcount: number; gross: number; employer: number; net: number }>();
      for (const s of slips) {
        const d = s.department || 'Unassigned';
        const row = by.get(d) ?? { department: d, headcount: 0, gross: 0, employer: 0, net: 0 };
        row.headcount += 1;
        row.gross = r2(row.gross + n(s.grossSalary));
        row.employer = r2(row.employer + n(s.pfEmployerContribution) + n(s.esiEmployerContribution));
        row.net = r2(row.net + n(s.netSalary));
        by.set(d, row);
      }
      return {
        columns: [
          { key: 'department', label: 'Department' },
          { key: 'headcount', label: 'Headcount' },
          { key: 'gross', label: 'Gross', money: true },
          { key: 'employer', label: 'Employer PF + ESI', money: true },
          { key: 'ctc', label: 'Cost to company', money: true },
          { key: 'avg', label: 'Average CTC', money: true },
          { key: 'net', label: 'Net paid', money: true },
        ],
        rows: [...by.values()]
          .map((d) => ({ ...d, ctc: r2(d.gross + d.employer), avg: r2((d.gross + d.employer) / d.headcount) }))
          .sort((a, b) => b.ctc - a.ctc),
      };
    }
  }
}

/**
 * A payroll report for one month, computed from the salary slips of that
 * month's payroll runs (draft runs have none).
 */
export default function PayrollSlipReport({ kind, title, subtitle }: { kind: SlipReportKind; title: string; subtitle: string }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [slips, setSlips] = useState<SalarySlip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const all = await PayrollRunsService.allSlips({ month, year });
      setSlips(all.filter((s) => s.status !== 'Cancelled'));
    } catch (e) {
      setError(apiError(e, 'Could not load salary slips'));
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? slips.filter((s) => `${s.employeeName} ${s.employeeCode} ${s.department}`.toLowerCase().includes(q)) : slips;
  }, [slips, search]);
  const report = useMemo(() => buildSlipReport(kind, visible), [kind, visible]);
  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    (report.columns ?? []).filter((c) => c.money).forEach((c) => (t[c.key] = r2((report.rows ?? []).reduce((s, r) => s + n(r[c.key]), 0))));
    return t;
  }, [report]);

  const handleExport = () => exportToCsv(`payroll-${kind}-${year}-${String(month).padStart(2, '0')}`, report.rows);

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <select aria-label="Month" className="border rounded-lg px-2 py-2 text-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {monthName(i + 1)}
              </option>
            ))}
          </select>
          <input aria-label="Year" type="number" className="border rounded-lg px-2 py-2 text-sm w-24" value={year} onChange={(e) => setYear(Number(e.target.value))} />
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} disabled={!report.rows.length} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export CSV
          </button>
          {kind === 'payslips' ? (
            <button onClick={() => printPayslips(visible)} disabled={!visible.length} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-50">
              <Printer className="h-4 w-4" /> Print payslips
            </button>
          ) : (
            <button onClick={() => printCurrentView()} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
              <Printer className="h-4 w-4" /> Print
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className="bg-white border rounded-lg p-3">
          <div className="text-xs text-gray-500">Rows</div>
          <div className="text-xl font-semibold">{(report.rows ?? []).length}</div>
        </div>
        {report.columns
          .filter((c) => c.money)
          .slice(-3)
          .map((c) => (
            <div key={c.key} className="bg-white border rounded-lg p-3">
              <div className="text-xs text-gray-500">Total {(c.label ?? '').toLowerCase()}</div>
              <div className="text-xl font-semibold">{inr(totals[c.key])}</div>
            </div>
          ))}
      </div>

      <input
        placeholder="Search employee, code or department"
        className="w-full md:w-80 border rounded-lg px-3 py-2 text-sm"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-left">
            <tr>
              {(report.columns ?? []).map((c) => (
                <th key={c.key} className={`px-3 py-2 ${c.money ? 'text-right' : ''}`}>
                  {c.label}
                </th>
              ))}
              {kind === 'payslips' && <th className="px-3 py-2"></th>}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={(report.columns ?? []).length + 1} className="px-3 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && (report.rows ?? []).length === 0 && (
              <tr>
                <td colSpan={(report.columns ?? []).length + 1} className="px-3 py-6 text-center text-gray-500">
                  No processed payroll for {monthName(month)} {year}. Process a run under Payroll &gt; Run Payroll.
                </td>
              </tr>
            )}
            {(report.rows ?? []).map((row, i) => (
              <tr key={i} className="border-t">
                {(report.columns ?? []).map((c) => (
                  <td key={c.key} className={`px-3 py-2 ${c.money ? 'text-right' : ''}`}>
                    {c.money ? inr(row[c.key]) : row[c.key]}
                  </td>
                ))}
                {kind === 'payslips' && (
                  <td className="px-3 py-2">
                    <button className="px-2 py-1 text-xs border rounded" onClick={() => printPayslips([visible[i]])}>
                      Payslip
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {(report.rows ?? []).length > 0 && (
              <tr className="border-t bg-gray-50 font-semibold">
                {(report.columns ?? []).map((c, i) => (
                  <td key={c.key} className={`px-3 py-2 ${c.money ? 'text-right' : ''}`}>
                    {c.money ? inr(totals[c.key]) : i === 0 ? 'Total' : ''}
                  </td>
                ))}
                {kind === 'payslips' && <td />}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
