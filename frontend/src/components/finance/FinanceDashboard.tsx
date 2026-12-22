'use client';

import { timeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, BookOpen, Calculator,
  Download, FileText, Info, Printer, Receipt, RefreshCw, Settings, SlidersHorizontal, Wallet,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { FinanceService, type FinanceDashboardStats, type DashboardAgingSummary } from '@/services/finance.service';
import { exportToCsv } from '@/lib/export';

type PeriodKey = 'this-month' | 'last-month' | 'quarter' | 'year' | 'custom';

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'this-month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'quarter', label: 'Quarter to date' },
  { key: 'year', label: 'Year to date' },
  { key: 'custom', label: 'Custom dates' },
];

const SECTIONS = {
  kpis: 'Key figures',
  alerts: 'Alerts',
  trends: 'Revenue and profit trend',
  cashFlow: 'Cash flow',
  aging: 'Receivables and payables ageing',
  breakdown: 'Revenue and expense breakdown',
  ratios: 'Financial ratios',
  cash: 'Cash and bank accounts',
  journals: 'Recent journals',
  quickActions: 'Quick actions',
} as const;
type SectionKey = keyof typeof SECTIONS;
const LAYOUT_KEY = 'finance-dashboard-sections';
const COLORS = ['#2563EB', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#64748B'];

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function rangeFor(key: PeriodKey, custom: { from: string; to: string }) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case 'last-month':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'quarter':
      return { from: iso(new Date(y, m - (m % 3), 1)), to: iso(now) };
    case 'year':
      return { from: iso(new Date(y, 0, 1)), to: iso(now) };
    case 'custom':
      return custom;
    default:
      return { from: iso(new Date(y, m, 1)), to: iso(now) };
  }
}

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n ?? 0));
const compact = (n: number) =>
  new Intl.NumberFormat('en-IN', { notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(n);
const num = (n: number | null | undefined, suffix = '') => (n === null || n === undefined ? '—' : `${n.toFixed(2)}${suffix}`);

const quickActions = [
  { icon: BookOpen, label: 'Journal entry', href: '/finance/accounting/add', description: 'Record a manual journal' },
  { icon: Receipt, label: 'Record payment or receipt', href: '/finance/payments/add', description: 'Money in or out against invoices' },
  { icon: FileText, label: 'Create invoice', href: '/finance/invoices/add', description: 'Bill a customer' },
  { icon: Calculator, label: 'Bank reconciliation', href: '/finance/cash/bank-reconciliation', description: 'Match bank statements' },
  { icon: BarChart3, label: 'Financial reports', href: '/finance/reports', description: 'P&L, balance sheet, trial balance' },
  { icon: Settings, label: 'Period close', href: '/finance/period-operations/close', description: 'Close the accounting period' },
];

function loadLayout(): Record<SectionKey, boolean> {
  const all = Object.fromEntries(Object.keys(SECTIONS).map((k) => [k, true])) as Record<SectionKey, boolean>;
  if (typeof window === 'undefined') return all;
  try {
    const saved = JSON.parse(window.localStorage.getItem(LAYOUT_KEY) || '{}');
    return { ...all, ...saved };
  } catch {
    return all;
  }
}

export default function FinanceDashboard() {
  const [period, setPeriod] = useState<PeriodKey>('this-month');
  const [custom, setCustom] = useState(() => rangeFor('this-month', { from: '', to: '' }));
  const range = useMemo(() => rangeFor(period, custom), [period, custom]);
  const [stats, setStats] = useState<FinanceDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<Record<SectionKey, boolean>>(() =>
    Object.fromEntries(Object.keys(SECTIONS).map((k) => [k, true])) as Record<SectionKey, boolean>,
  );
  useEffect(() => setLayout(loadLayout()), []);
  const [showLayout, setShowLayout] = useState(false);

  const load = useCallback(async () => {
    if (!range.from || !range.to || range.from > range.to) {
      setError('Choose a start date on or before the end date.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setStats(await FinanceService.getDashboardStats(range));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the finance dashboard');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleSection = (key: SectionKey) => {
    const next = { ...layout, [key]: !layout[key] };
    setLayout(next);
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
  };

  const exportCsv = () => {
    if (!stats) return;
    const o = stats.overview;
    const rows: { section: string; item: string; value: number | string | null }[] = [
      { section: 'Period', item: 'From', value: stats.from },
      { section: 'Period', item: 'To', value: stats.to },
      { section: 'Overview', item: 'Revenue', value: o.totalRevenue },
      { section: 'Overview', item: 'Expenses', value: o.totalExpenses },
      { section: 'Overview', item: 'Net profit', value: o.netProfit },
      { section: 'Overview', item: 'Profit margin %', value: o.profitMargin },
      { section: 'Balance sheet', item: 'Total assets', value: o.totalAssets },
      { section: 'Balance sheet', item: 'Total liabilities', value: o.totalLiabilities },
      { section: 'Balance sheet', item: 'Equity', value: o.equity },
      { section: 'Balance sheet', item: 'Working capital', value: o.workingCapital },
      { section: 'Ratios', item: 'Current ratio', value: o.currentRatio },
      { section: 'Ratios', item: 'Quick ratio', value: o.quickRatio },
      { section: 'Ratios', item: 'Debt to equity', value: o.debtToEquity },
      { section: 'Cash', item: 'Total cash', value: stats.cashPosition.totalCash },
      ...stats.cashPosition.accounts.map((a) => ({ section: 'Cash', item: `${a.code} ${a.name}`, value: a.balance })),
      ...stats.accountsReceivable.aging.map((a) => ({ section: 'Receivables', item: a.period, value: a.amount })),
      ...stats.accountsPayable.aging.map((a) => ({ section: 'Payables', item: a.period, value: a.amount })),
      ...stats.revenueByCategory.map((a) => ({ section: 'Revenue', item: a.name, value: a.value })),
      ...stats.expenseByCategory.map((a) => ({ section: 'Expenses', item: a.name, value: a.value })),
      ...stats.kpiTrends.map((t) => ({ section: 'Monthly revenue', item: t.month, value: t.revenue })),
      ...stats.kpiTrends.map((t) => ({ section: 'Monthly profit', item: t.month, value: t.profit })),
    ];
    exportToCsv(`finance-dashboard-${stats.from}-to-${stats.to}.csv`, rows, [
      { key: 'section', label: 'Section' },
      { key: 'item', label: 'Item' },
      { key: 'value', label: 'Value' },
    ]);
  };

  const o = stats?.overview;
  const show = (k: SectionKey) => layout[k] && !!stats;

  return (
    <div className="space-y-4 p-4 print:p-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Finance dashboard</h1>
          <p className="text-sm text-gray-500">
            From the posted ledger{stats ? `, ${stats.from} to ${stats.to}` : ''}
            {stats ? ` · updated ${timeText(stats.lastUpdated)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2 print:hidden">
          <label className="text-sm">
            <span className="block text-gray-600">Period</span>
            <select
              value={period}
              onChange={(e) => {
                const key = e.target.value as PeriodKey;
                if (key === 'custom') setCustom(range);
                setPeriod(key);
              }}
              className="rounded-md border px-3 py-2"
            >
              {PERIODS.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>
          </label>
          {period === 'custom' && (
            <>
              <label className="text-sm">
                <span className="block text-gray-600">From</span>
                <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className="rounded-md border px-3 py-2" />
              </label>
              <label className="text-sm">
                <span className="block text-gray-600">To</span>
                <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className="rounded-md border px-3 py-2" />
              </label>
            </>
          )}
          <button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => setShowLayout((v) => !v)} className="inline-flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm hover:bg-gray-50">
            <SlidersHorizontal className="h-4 w-4" /> Customize
          </button>
          <button onClick={exportCsv} disabled={!stats} className="inline-flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
            <Download className="h-4 w-4" /> CSV
          </button>
          <button onClick={() => window.print()} disabled={!stats} className="inline-flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
      </div>

      {showLayout && (
        <div className="rounded-lg border bg-white p-4 print:hidden">
          <p className="mb-2 text-sm font-medium text-gray-700">Show on this dashboard (saved in this browser)</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(SECTIONS) as SectionKey[]).map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={layout[k]} onChange={() => toggleSection(k)} />
                {SECTIONS[k]}
              </label>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}
      {loading && !stats && <div className="h-64 animate-pulse rounded-lg bg-gray-100" />}

      {show('kpis') && o && stats && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi title="Revenue" value={money(o.totalRevenue)} note={`Expenses ${money(o.totalExpenses)}`} />
          <Kpi
            title="Net profit"
            value={money(o.netProfit)}
            note={`${num(o.profitMargin, '%')} margin`}
            tone={o.netProfit >= 0 ? 'up' : 'down'}
          />
          <Kpi
            title="Cash and bank"
            value={money(stats.cashPosition.totalCash)}
            note={stats.cashPosition.change === null ? `Opening ${money(stats.cashPosition.openingCash)}` : `${num(stats.cashPosition.change, '%')} since period start`}
            tone={stats.cashPosition.totalCash >= stats.cashPosition.openingCash ? 'up' : 'down'}
            href="/finance/cash"
          />
          <Kpi
            title="Receivables / payables"
            value={`${money(stats.accountsReceivable.total)} / ${money(stats.accountsPayable.total)}`}
            note={`${num(stats.accountsReceivable.overduePercentage, '%')} of receivables overdue`}
            href="/finance/receivables/aging"
          />
        </div>
      )}

      {show('alerts') && stats && (
        <Card title="Alerts">
          {(stats.alerts ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">Nothing needs attention.</p>
          ) : (
            <ul className="space-y-2">
              {(stats.alerts ?? []).map((a) => (
                <li key={a.id} className={`flex items-start gap-2 rounded-md p-2 text-sm ${a.type === 'error' ? 'bg-red-50 text-red-800' : a.type === 'warning' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800'}`}>
                  {a.type === 'info' ? <Info className="mt-0.5 h-4 w-4" /> : <AlertTriangle className="mt-0.5 h-4 w-4" />}
                  <div className="flex-1">
                    <span className="font-medium">{a.title}.</span> {a.message}
                  </div>
                  {a.href && (
                    <Link href={a.href} className="whitespace-nowrap font-medium underline">Open</Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {show('trends') && stats && (
          <Card title="Revenue and profit, last 12 months">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={stats.kpiTrends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis tickFormatter={compact} fontSize={12} />
                <Tooltip formatter={(v: number) => money(v)} />
                <Legend />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#2563EB" fill="#BFDBFE" />
                <Area type="monotone" dataKey="profit" name="Profit" stroke="#10B981" fill="#A7F3D0" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        )}
        {show('cashFlow') && stats && (
          <Card title="Cash flow in the period">
            {(stats.cashFlowData ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No bank or cash postings in this period.</p>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats.cashFlowData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis tickFormatter={compact} fontSize={12} />
                  <Tooltip formatter={(v: number) => money(v)} />
                  <Legend />
                  <Bar dataKey="operating" name="Operating" fill="#2563EB" />
                  <Bar dataKey="investing" name="Investing" fill="#F59E0B" />
                  <Bar dataKey="financing" name="Financing" fill="#8B5CF6" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        )}
        {show('aging') && stats && (
          <>
            <AgingCard title="Receivables ageing" data={stats.accountsReceivable} daysLabel="Days sales outstanding" href="/finance/receivables/aging" />
            <AgingCard title="Payables ageing" data={stats.accountsPayable} daysLabel="Days payables outstanding" href="/finance/accounts-payable" />
          </>
        )}
        {show('breakdown') && stats && (
          <>
            <Breakdown title="Revenue by account" data={stats.revenueByCategory} />
            <Breakdown title="Expenses by type" data={stats.expenseByCategory} />
          </>
        )}
        {show('ratios') && o && stats && (
          <Card title="Financial ratios">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Stat label="Current ratio" value={num(o.currentRatio)} />
              <Stat label="Quick ratio" value={num(o.quickRatio)} />
              <Stat label="Debt to equity" value={num(o.debtToEquity)} />
              <Stat label="Working capital" value={money(o.workingCapital)} />
              <Stat label="Gross margin" value={num(stats.profitability.grossMargin, '%')} />
              <Stat label="Operating margin" value={num(stats.profitability.operatingMargin, '%')} />
              <Stat label="Return on assets (period)" value={num(o.returnOnAssets, '%')} />
              <Stat label="Return on equity (period)" value={num(o.returnOnEquity, '%')} />
              <Stat label="Total assets" value={money(o.totalAssets)} />
              <Stat label="Total liabilities" value={money(o.totalLiabilities)} />
            </dl>
          </Card>
        )}
        {show('cash') && stats && (
          <Card title="Cash and bank accounts">
            {(stats.cashPosition.accounts ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No cash or bank ledger accounts yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {(stats.cashPosition.accounts ?? []).map((a) => (
                  <li key={a.id} className="flex justify-between py-2">
                    <span className="flex items-center gap-2"><Wallet className="h-4 w-4 text-gray-400" />{a.code} {a.name}</span>
                    <span className="font-medium">{money(a.balance)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {show('journals') && stats && (
        <Card title="Recent journals" action={<Link href="/finance/accounting/journal-entries" className="text-sm text-blue-600 hover:underline">All journals</Link>}>
          {(stats.recentJournals ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">Nothing posted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-gray-500">
                  <tr><th className="py-1 pr-3">Date</th><th className="pr-3">Journal</th><th className="pr-3">Source</th><th className="pr-3">Reference</th><th className="pr-3">Description</th><th className="text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y">
                  {(stats.recentJournals ?? []).map((j) => (
                    <tr key={j.id}>
                      <td className="py-1 pr-3">{j.date}</td>
                      <td className="pr-3">
                        <Link href={`/finance/accounting/view/${j.id}`} className="text-blue-600 hover:underline">{j.journalNumber}</Link>
                      </td>
                      <td className="pr-3">{j.source}</td>
                      <td className="pr-3">{j.reference ?? ''}</td>
                      <td className="pr-3">{j.description}</td>
                      <td className="text-right">{money(j.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {layout.quickActions && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
          {quickActions.map((a) => (
            <Link key={a.href} href={a.href} className="flex items-start gap-3 rounded-lg border bg-white p-3 hover:border-blue-300 hover:shadow-sm">
              <a.icon className="mt-0.5 h-5 w-5 text-blue-600" />
              <div>
                <div className="font-medium text-gray-900">{a.label}</div>
                <div className="text-xs text-gray-500">{a.description}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Kpi({ title, value, note, tone, href }: { title: string; value: string; note: string; tone?: 'up' | 'down'; href?: string }) {
  const body = (
    <div className="h-full rounded-lg border bg-white p-4">
      <div className="flex items-center justify-between text-sm text-gray-500">
        {title}
        {tone === 'up' && <ArrowUpRight className="h-4 w-4 text-green-600" />}
        {tone === 'down' && <ArrowDownRight className="h-4 w-4 text-red-600" />}
      </div>
      <div className="mt-1 text-xl font-bold text-gray-900">{value}</div>
      <div className="mt-1 text-xs text-gray-500">{note}</div>
    </div>
  );
  return href ? <Link href={href} className="block hover:shadow-sm">{body}</Link> : body;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-right font-medium text-gray-900">{value}</dd>
    </>
  );
}

function AgingCard({ title, data, daysLabel, href }: { title: string; data: DashboardAgingSummary; daysLabel: string; href: string }) {
  return (
    <Card title={title} action={<Link href={href} className="text-sm text-blue-600 hover:underline">Details</Link>}>
      <div className="mb-3 flex justify-between text-sm">
        <span>Outstanding <b>{money(data.total)}</b></span>
        <span>Overdue <b>{money(data.overdue)}</b> ({num(data.overduePercentage, '%')})</span>
      </div>
      <ul className="space-y-2 text-sm">
        {(data.aging ?? []).map((a) => (
          <li key={a.period}>
            <div className="flex justify-between"><span>{a.period}</span><span>{money(a.amount)}</span></div>
            <div className="h-2 rounded bg-gray-100">
              <div className="h-2 rounded bg-blue-500" style={{ width: `${Math.min(100, a.percentage)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">
        {daysLabel}: {data.averageDays === null ? '—' : `${data.averageDays} days`} · {data.parties} parties
      </p>
    </Card>
  );
}

function Breakdown({ title, data }: { title: string; data: Array<{ name: string; value: number; percentage: number }> }) {
  return (
    <Card title={title}>
      {data.length === 0 ? (
        <p className="text-sm text-gray-500">Nothing posted in this period.</p>
      ) : (
        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80}>
                {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v: number) => money(v)} />
            </PieChart>
          </ResponsiveContainer>
          <ul className="w-full space-y-1 text-sm">
            {data.map((d, i) => (
              <li key={d.name} className="flex justify-between gap-2">
                <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{d.name}</span>
                <span>{money(d.value)} · {d.percentage}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
