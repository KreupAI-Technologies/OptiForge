'use client'

import { useMemo, useState } from 'react'
import { useLoader } from '@/components/ui/LiveTabShell'
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts'
import { formatAmount, resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods'
import { FinancialReportsService, type FinancialRatios } from '@/services/financial-reports.service'

type Unit = 'x' | '%' | 'days' | 'money'
interface Def {
  group: keyof Pick<FinancialRatios, 'liquidity' | 'profitability' | 'leverage' | 'efficiency'>
  key: string
  name: string
  formula: string
  unit: Unit
  /** A common rule of thumb, shown for reference only. */
  guide?: { text: string; ok: (v: number) => boolean }
}

const DEFS: Def[] = [
  { group: 'liquidity', key: 'currentRatio', name: 'Current ratio', formula: 'Current assets / current liabilities', unit: 'x', guide: { text: '1.5 or more', ok: (v) => v >= 1.5 } },
  { group: 'liquidity', key: 'quickRatio', name: 'Quick ratio', formula: '(Current assets - inventory) / current liabilities', unit: 'x', guide: { text: '1 or more', ok: (v) => v >= 1 } },
  { group: 'liquidity', key: 'cashRatio', name: 'Cash ratio', formula: 'Cash and bank / current liabilities', unit: 'x' },
  { group: 'liquidity', key: 'workingCapital', name: 'Working capital', formula: 'Current assets - current liabilities', unit: 'money', guide: { text: 'positive', ok: (v) => v > 0 } },
  { group: 'profitability', key: 'grossMargin', name: 'Gross margin', formula: '(Revenue - cost of goods sold) / revenue', unit: '%' },
  { group: 'profitability', key: 'operatingMargin', name: 'Operating margin', formula: 'Operating profit / revenue', unit: '%' },
  { group: 'profitability', key: 'netMargin', name: 'Net margin', formula: 'Net profit / revenue', unit: '%' },
  { group: 'profitability', key: 'returnOnAssets', name: 'Return on assets', formula: 'Net profit / total assets', unit: '%' },
  { group: 'profitability', key: 'returnOnEquity', name: 'Return on equity', formula: 'Net profit / equity', unit: '%' },
  { group: 'leverage', key: 'debtToEquity', name: 'Debt to equity', formula: 'Total liabilities / equity', unit: 'x', guide: { text: '2 or less', ok: (v) => v <= 2 } },
  { group: 'leverage', key: 'debtRatio', name: 'Debt ratio', formula: 'Total liabilities / total assets', unit: 'x' },
  { group: 'leverage', key: 'equityRatio', name: 'Equity ratio', formula: 'Equity / total assets', unit: 'x' },
  { group: 'leverage', key: 'interestCover', name: 'Interest cover', formula: 'Operating profit / finance costs', unit: 'x', guide: { text: '3 or more', ok: (v) => v >= 3 } },
  { group: 'efficiency', key: 'assetTurnover', name: 'Asset turnover', formula: 'Revenue / total assets', unit: 'x' },
  { group: 'efficiency', key: 'inventoryTurnover', name: 'Inventory turnover', formula: 'Cost of goods sold / inventory', unit: 'x' },
  { group: 'efficiency', key: 'daysInventory', name: 'Days inventory', formula: 'Inventory / cost of goods sold per day', unit: 'days' },
  { group: 'efficiency', key: 'daysSalesOutstanding', name: 'Days sales outstanding', formula: 'Receivables / revenue per day', unit: 'days' },
  { group: 'efficiency', key: 'daysPayableOutstanding', name: 'Days payable outstanding', formula: 'Payables / cost of goods sold per day', unit: 'days' },
]

const GROUPS: { key: Def['group']; title: string }[] = [
  { key: 'liquidity', title: 'Liquidity' },
  { key: 'profitability', title: 'Profitability' },
  { key: 'leverage', title: 'Leverage' },
  { key: 'efficiency', title: 'Efficiency' },
]

function show(v: number | null | undefined, unit: Unit) {
  if (v === null || v === undefined) return '—'
  if (unit === 'money') return formatAmount(v)
  if (unit === '%') return `${v.toFixed(1)}%`
  if (unit === 'days') return `${v} days`
  return v.toFixed(2)
}

/** Ratios from the posted ledger: the balance sheet at the end date and the profit and loss over the period. */
export default function FinancialRatiosPage() {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom])
  const { data: r, loading, error, retry } = useLoader(
    () => FinancialReportsService.getRatios({ startDate: range.from, asOfDate: range.to }),
    [range.from, range.to],
  )

  return (
    <StatementFrame
      title="Financial Ratios"
      subtitle={r ? `Balance sheet at ${r.asOfDate}; profit and loss ${r.periodStart} to ${r.asOfDate}` : 'From the posted general ledger'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={<PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />}
    >
      {r && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <Figure label="Revenue" value={formatAmount(r.basis.revenue)} />
            <Figure label="Net profit" value={formatAmount(r.basis.netProfit)} tone={r.basis.netProfit < 0 ? 'text-red-600' : 'text-green-700'} />
            <Figure label="Total assets" value={formatAmount(r.basis.totalAssets)} />
            <Figure label="Total liabilities" value={formatAmount(r.basis.totalLiabilities)} />
            <Figure label="Equity" value={formatAmount(r.basis.equity)} />
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {GROUPS.map((g) => (
              <div key={g.key} className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
                <div className="border-b border-gray-100 px-4 py-2 font-semibold text-gray-900">{g.title}</div>
                <table className="w-full text-sm">
                  <tbody>
                    {DEFS.filter((d) => d.group === g.key).map((d) => {
                      const v = (r[g.key] as Record<string, number | null>)[d.key]
                      const judged = d.guide && v !== null && v !== undefined
                      return (
                        <tr key={d.key} className="border-t border-gray-100">
                          <td className="px-4 py-2">
                            <div className="font-medium text-gray-900">{d.name}</div>
                            <div className="text-xs text-gray-500">{d.formula}</div>
                          </td>
                          <td className="px-4 py-2 text-right text-lg font-semibold tabular-nums">{show(v, d.unit)}</td>
                          <td className="w-40 px-4 py-2 text-xs">
                            {d.guide && (
                              <span className={judged ? (d.guide.ok(v as number) ? 'text-green-700' : 'text-orange-600') : 'text-gray-500'}>
                                Rule of thumb: {d.guide.text}
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">A dash means the ratio cannot be worked out, for example when its denominator is zero.</p>
        </>
      )}
    </StatementFrame>
  )
}
