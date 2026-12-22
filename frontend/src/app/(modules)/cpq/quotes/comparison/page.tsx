'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, GitCompare } from 'lucide-react'
import { cpqAnalyticsLiveService, type CPQQuoteVersionRow } from '@/services/cpq/cpq-analytics-live.service'
import { exportToCsv } from '@/lib/export'

const MAX = 3
const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)

/** Side-by-side comparison of the versions of a revised quote. */
export default function CPQQuotesComparisonPage() {
  const [rows, setRows] = useState<CPQQuoteVersionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [quoteNumber, setQuoteNumber] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  useEffect(() => {
    cpqAnalyticsLiveService
      .getQuoteVersions()
      .then((r) => {
        setRows(r)
        const first = r[0]?.quoteNumber ?? ''
        setQuoteNumber(first || '')
        setSelected(r.filter((x) => x.quoteNumber === first).slice(-2).map((x) => x.id))
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load quote versions'))
      .finally(() => setLoading(false))
  }, [])

  const quotes = useMemo(() => [...new Set(rows.map((r) => r.quoteNumber ?? ''))].filter(Boolean), [rows])
  const versions = rows.filter((r) => r.quoteNumber === quoteNumber)
  const chosen = versions.filter((v) => selected.includes(v.id))
  const base = chosen[0]

  const pickQuote = (n: string) => {
    setQuoteNumber(n)
    setSelected(rows.filter((x) => x.quoteNumber === n).slice(-2).map((x) => x.id))
  }
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX ? s : [...s, id]))

  const value = (v: CPQQuoteVersionRow) => Number(v.value) || 0
  const delta = (v: CPQQuoteVersionRow) => {
    if (!base || v.id === base.id) return null
    const d = value(v) - value(base)
    const pct = value(base) ? (d / value(base)) * 100 : 0
    return { d, pct }
  }

  const fields: Array<[string, (v: CPQQuoteVersionRow) => React.ReactNode]> = [
    ['Quote number', (v) => <Link href={`/cpq/quotes/view/${v.id}`} className="text-blue-600 hover:underline">{v.versionQuoteNumber}</Link>],
    ['Status', (v) => v.quoteStatus ?? v.status],
    [
      'Total',
      (v) => {
        const c = delta(v)
        return (
          <span>
            {money(value(v), v.currency)}
            {c && c.d !== 0 && (
              <span className={`ml-1 text-xs ${c.d > 0 ? 'text-green-700' : 'text-red-700'}`}>
                ({c.d > 0 ? '+' : ''}{money(c.d, v.currency)}, {Number(c.pct ?? 0).toFixed(1)}%)
              </span>
            )}
          </span>
        )
      },
    ],
    ['Discount', (v) => `${Number(v.discountPercentage ?? 0)}%`],
    ['Lines', (v) => v.itemCount ?? 0],
    ['Payment terms', (v) => v.paymentTerms || '-'],
    ['Delivery terms', (v) => v.deliveryTerms || '-'],
    ['Valid for', (v) => (v.validityDays ? `${v.validityDays} days` : '-')],
    ['What changed', (v) => (v.changes ?? []).join('; ') || '-'],
    ['Created', (v) => `${(v.createdDate ?? '').slice(0, 10)}${v.createdBy ? ` by ${v.createdBy}` : ''}`],
  ]

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitCompare className="w-6 h-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Compare quote versions</h1>
            <p className="text-sm text-gray-600">
              Pick a revised quote and up to {MAX} of its versions. Versions are made from a quote with Revise on{' '}
              <Link href="/cpq/quotes/versions" className="text-blue-600 hover:underline">quote versions</Link>.
            </p>
          </div>
        </div>
        <button
          disabled={!chosen.length}
          onClick={() =>
            exportToCsv(
              'quote-comparison',
              chosen.map((v) => ({
                Quote: v.versionQuoteNumber,
                Version: v.version,
                Status: v.quoteStatus ?? v.status,
                Total: value(v),
                'Discount %': Number(v.discountPercentage ?? 0),
                Lines: v.itemCount ?? 0,
                'Payment terms': v.paymentTerms ?? '',
                'Delivery terms': v.deliveryTerms ?? '',
                'Valid days': v.validityDays ?? '',
              })),
            )
          }
          className="inline-flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> Export
        </button>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>}

      {!loading && !error && quotes.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-sm text-gray-600">
          No quote has been revised yet. Open a quote and create a new version to compare them here.
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-gray-200 p-3 flex flex-wrap items-center gap-3">
            <label className="text-sm text-gray-700">
              Quote{' '}
              <select value={quoteNumber} onChange={(e) => pickQuote(e.target.value)} className="ml-1 px-3 py-2 border border-gray-300 rounded-lg text-sm">
                {quotes.map((q) => (
                  <option key={q} value={q}>{q} ({rows.find((r) => r.quoteNumber === q)?.customerName ?? ''})</option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              {versions.map((v) => (
                <label key={v.id} className={`text-sm px-3 py-1.5 rounded-lg border cursor-pointer ${selected.includes(v.id) ? 'bg-blue-50 border-blue-300 text-blue-800' : 'border-gray-300 text-gray-700'}`}>
                  <input type="checkbox" className="mr-1" checked={selected.includes(v.id)} onChange={() => toggle(v.id)} />
                  {v.version}
                </label>
              ))}
            </div>
          </div>

          {chosen.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left">
                    <th className="px-3 py-2 text-gray-500 font-medium w-40" />
                    {chosen.map((v) => (
                      <th key={v.id} className="px-3 py-2 font-semibold text-gray-900">{v.version}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields.map(([label, render]) => (
                    <tr key={label} className="border-b border-gray-100 align-top">
                      <td className="px-3 py-2 text-gray-600">{label}</td>
                      {chosen.map((v) => (
                        <td key={v.id} className="px-3 py-2 text-gray-900">{render(v)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {chosen.length > 1 && <p className="px-3 py-2 text-xs text-gray-500">Differences are against {base?.version}.</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}
