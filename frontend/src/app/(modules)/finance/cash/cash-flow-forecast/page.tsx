'use client'

import { percentOf } from '@/lib/date-text';
import { useEffect, useState } from 'react'
import { AlertTriangle, Download, Save, Trash2 } from 'lucide-react'
import { useLoader } from '@/components/ui/LiveTabShell'
import { Figure, StatementFrame } from '@/components/finance/statements/StatementParts'
import { formatAmount } from '@/components/finance/statements/statement-periods'
import { FinancialReportsService, type CashForecastAssumptions, type ExpectedItem } from '@/services/financial-reports.service'
import { FinanceService } from '@/services/finance.service'
import { exportToCsv } from '@/lib/export'
import { localDay } from '@/lib/local-day'

/** Starting points for the assumptions; every field stays editable. */
const PRESETS: { key: string; label: string; values: Omit<CashForecastAssumptions, 'horizonDays' | 'bucket' | 'includeRunRate'> }[] = [
  { key: 'expected', label: 'As invoiced', values: { collectionEfficiency: 100, collectionDelayDays: 0, paymentDelayDays: 0 } },
  { key: 'cautious', label: 'Cautious', values: { collectionEfficiency: 90, collectionDelayDays: 15, paymentDelayDays: 0 } },
  { key: 'stress', label: 'Stress', values: { collectionEfficiency: 75, collectionDelayDays: 30, paymentDelayDays: 0 } },
]

const DEFAULTS: CashForecastAssumptions = {
  horizonDays: 90,
  bucket: 'week',
  includeRunRate: true,
  ...PRESETS[0].values,
}

const STATUS_STYLE = {
  surplus: 'bg-green-100 text-green-700',
  deficit: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
} as const

function NumberField(props: { label: string; value: number; min: number; max: number; suffix: string; onChange: (n: number) => void }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-gray-500">{props.label}</span>
      <span className="flex items-center gap-1">
        <input
          type="number"
          min={props.min}
          max={props.max}
          value={props.value}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (Number.isFinite(n)) props.onChange(Math.min(Math.max(n, props.min), props.max))
          }}
          className="w-20 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
        />
        <span className="text-xs text-gray-500">{props.suffix}</span>
      </span>
    </label>
  )
}

function ItemsTable({ title, items, empty }: { title: string; items: ExpectedItem[]; empty: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="border-b border-gray-100 px-4 py-2 text-sm font-semibold text-gray-900">{title}</div>
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            <th className="px-4 py-1.5 text-left">Document</th>
            <th className="px-4 py-1.5 text-left">Party</th>
            <th className="px-4 py-1.5 text-left">Due</th>
            <th className="px-4 py-1.5 text-left">Expected</th>
            <th className="px-4 py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.length ? (
            items.map((i, n) => (
              <tr key={`${i.documentNumber}-${n}`} className="border-t border-gray-100">
                <td className="px-4 py-1.5 font-mono text-xs">{i.documentNumber}</td>
                <td className="px-4 py-1.5">{i.partyName}</td>
                <td className={`px-4 py-1.5 ${i.dueDate < i.expectedDate ? 'text-red-600' : ''}`}>{i.dueDate}</td>
                <td className="px-4 py-1.5">{i.expectedDate}</td>
                <td className="px-4 py-1.5 text-right tabular-nums">{formatAmount(i.amount)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={5} className="px-4 py-3 text-center text-gray-500">{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Cash forecast: today's cash and bank balance, rolled forward by open
 * customer invoices (when they are due, with the collection assumptions),
 * open supplier invoices, and the recent run rate of other payments.
 */
export default function CashFlowForecastPage() {
  const [a, setA] = useState<CashForecastAssumptions>(DEFAULTS)
  const { data: f, loading, error, retry } = useLoader(
    () => FinancialReportsService.getCashForecast(a),
    [a.horizonDays, a.bucket, a.collectionEfficiency, a.collectionDelayDays, a.paymentDelayDays, a.includeRunRate],
  )
  const set = <K extends keyof CashForecastAssumptions>(k: K, v: CashForecastAssumptions[K]) => setA((p) => ({ ...p, [k]: v }))

  const [saved, setSaved] = useState<any[]>([])
  const [savedTick, setSavedTick] = useState(0)
  const [name, setName] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  useEffect(() => {
    FinanceService.getForecastScenarios()
      .then((rows) => setSaved(Array.isArray(rows) ? rows : []))
      .catch(() => setSaved([]))
  }, [savedTick])

  const saveScenario = async () => {
    if (!name.trim()) return setSaveError('Give the scenario a name.')
    setSaveError(null)
    try {
      await FinanceService.createForecastScenario({
        name: name.trim(),
        assumptions: a,
        horizonMonths: Math.max(1, Math.round(a.horizonDays / 30)),
        growthRate: 0,
      })
      setName('')
      setSavedTick((t) => t + 1)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Could not save the scenario')
    }
  }
  const applyScenario = (s: any) => {
    const v = s?.assumptions ?? {}
    setA({
      horizonDays: Number(v.horizonDays ?? DEFAULTS.horizonDays),
      bucket: v.bucket === 'month' ? 'month' : 'week',
      collectionEfficiency: Number(v.collectionEfficiency ?? DEFAULTS.collectionEfficiency),
      collectionDelayDays: Number(v.collectionDelayDays ?? 0),
      paymentDelayDays: Number(v.paymentDelayDays ?? 0),
      includeRunRate: v.includeRunRate !== false,
    })
  }
  const deleteScenario = async (id: string) => {
    try {
      await FinanceService.deleteForecastScenario(id)
    } finally {
      setSavedTick((t) => t + 1)
    }
  }

  const exportCsv = () =>
    f &&
    exportToCsv(
      `cash-forecast-${localDay()}`,
      (f.periods ?? []).map((p) => ({
        Period: p.label,
        From: p.start,
        To: p.end,
        'Opening balance': p.openingBalance,
        'Customer receipts': p.receipts,
        'Supplier payments': p.supplierPayments,
        'Other payments': p.otherPayments,
        'Net cash flow': p.netCashFlow,
        'Closing balance': p.closingBalance,
        Status: p.status,
      })),
    )

  const maxAbs = Math.max(1, ...(f?.periods ?? []).map((p) => Math.abs(p.closingBalance)))

  return (
    <StatementFrame
      title="Cash Flow Forecast"
      subtitle="Today's cash and bank balance, rolled forward by open invoices and the recent rate of other payments"
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Horizon</span>
            <select value={a.horizonDays} onChange={(e) => set('horizonDays', Number(e.target.value))} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
              {[30, 60, 90, 180, 365].map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Periods</span>
            <select value={a.bucket} onChange={(e) => set('bucket', e.target.value as 'week' | 'month')} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
              <option value="week">Weeks</option>
              <option value="month">Months</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Starting point</span>
            <span className="flex gap-1">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => setA((prev) => ({ ...prev, ...p.values }))}
                  className="rounded-lg border border-gray-300 px-2 py-1.5 text-xs hover:bg-gray-50"
                >
                  {p.label}
                </button>
              ))}
            </span>
          </label>
          <NumberField label="Receivables collected" value={a.collectionEfficiency} min={0} max={100} suffix="%" onChange={(n) => set('collectionEfficiency', n)} />
          <NumberField label="Customers pay late by" value={a.collectionDelayDays} min={0} max={180} suffix="days" onChange={(n) => set('collectionDelayDays', n)} />
          <NumberField label="We pay suppliers late by" value={a.paymentDelayDays} min={0} max={180} suffix="days" onChange={(n) => set('paymentDelayDays', n)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={a.includeRunRate} onChange={(e) => set('includeRunRate', e.target.checked)} /> Include other regular payments
          </label>
          <button onClick={exportCsv} disabled={!f} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50">
            <Download className="h-4 w-4" /> Forecast CSV
          </button>
        </>
      }
    >
      {f && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Figure label="Cash and bank today" value={formatAmount(f.totals.openingBalance)} />
            <Figure label="Expected receipts" value={formatAmount(f.totals.receipts)} tone="text-green-700" note={`${f.openReceivables} open customer invoices`} />
            <Figure label="Expected payments" value={formatAmount(f.totals.payments)} tone="text-red-600" note={`${f.openPayables} open supplier invoices`} />
            <Figure
              label={`Balance after ${f.assumptions.horizonDays} days`}
              value={formatAmount(f.totals.closingBalance)}
              tone={f.totals.closingBalance < 0 ? 'text-red-600' : 'text-gray-900'}
              note={f.lowestBalance ? `Lowest ${formatAmount(f.lowestBalance.amount)} (${f.lowestBalance.period})` : undefined}
            />
          </div>
          {f.firstShortfall && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4" /> Cash goes below zero in {f.firstShortfall.period} ({formatAmount(f.firstShortfall.amount)}).
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Period</th>
                  <th className="px-3 py-2 text-right">Opening</th>
                  <th className="px-3 py-2 text-right">Customer receipts</th>
                  <th className="px-3 py-2 text-right">Supplier payments</th>
                  <th className="px-3 py-2 text-right">Other payments</th>
                  <th className="px-3 py-2 text-right">Net</th>
                  <th className="px-3 py-2 text-right">Closing</th>
                  <th className="px-3 py-2 text-left">Trend</th>
                </tr>
              </thead>
              <tbody>
                {(f.periods ?? []).map((p) => (
                  <tr key={p.start} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      {p.label}
                      <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${STATUS_STYLE[p.status]}`}>{p.status}</span>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(p.openingBalance)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-green-700">{p.receipts ? formatAmount(p.receipts) : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-red-600">{p.supplierPayments ? formatAmount(p.supplierPayments) : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-red-600">{p.otherPayments ? formatAmount(p.otherPayments) : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(p.netCashFlow)}</td>
                    <td className={`px-3 py-1.5 text-right font-medium tabular-nums ${p.closingBalance < 0 ? 'text-red-600' : ''}`}>{formatAmount(p.closingBalance)}</td>
                    <td className="w-40 px-3 py-1.5">
                      <div className="h-2 rounded bg-gray-100">
                        <div
                          className={`h-2 rounded ${p.closingBalance < 0 ? 'bg-red-500' : 'bg-cyan-500'}`}
                          style={{ width: `${percentOf(Math.abs(p.closingBalance), maxAbs)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ItemsTable title="Receipts expected in the horizon" items={f.expectedReceipts} empty="No customer invoice falls due in this horizon." />
            <ItemsTable title="Payments expected in the horizon" items={f.expectedPayments} empty="No supplier invoice falls due in this horizon." />
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm shadow-sm">
            <div className="mb-2 font-semibold text-gray-900">Saved scenarios</div>
            <div className="flex flex-wrap items-center gap-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name these assumptions" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm" />
              <button onClick={saveScenario} className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-3 py-1.5 text-sm text-white hover:bg-cyan-700">
                <Save className="h-4 w-4" /> Save
              </button>
              {saveError && <span className="text-red-600">{saveError}</span>}
            </div>
            <ul className="mt-3 divide-y divide-gray-100">
              {saved.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-1.5">
                  <button onClick={() => applyScenario(s)} className="text-left text-blue-700 hover:underline">
                    {s.name}
                    <span className="ml-2 text-xs text-gray-500">
                      {s.assumptions?.collectionEfficiency ?? '—'}% collected, {s.assumptions?.collectionDelayDays ?? 0} days late, {s.assumptions?.horizonDays ?? '—'} days
                    </span>
                  </button>
                  <button onClick={() => deleteScenario(s.id)} className="text-gray-400 hover:text-red-600" aria-label={`Delete ${s.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {!saved.length && <li className="py-1.5 text-gray-500">No saved scenarios yet.</li>}
            </ul>
          </div>
          <p className="text-xs text-gray-500">
            Overdue invoices are expected in the first period. Other payments are the cash paid in the last {f.runRate?.days ?? 90} days that was not
            against a supplier invoice ({f.runRate ? `${formatAmount(f.runRate.perDay)} a day` : 'left out'}). Receivables due after the horizon:{' '}
            {formatAmount(f.totals.receivablesAfterHorizon)}; payables: {formatAmount(f.totals.payablesAfterHorizon)}.
          </p>
        </>
      )}
    </StatementFrame>
  )
}
