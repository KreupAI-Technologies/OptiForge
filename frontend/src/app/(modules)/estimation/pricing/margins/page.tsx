'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, RefreshCw, Search } from 'lucide-react'
import { estimationPricingService, type PricingStatus } from '@/services/estimation-pricing.service'
import { byCustomer, marginRow, totals, type MarginRow, type MarginStatus } from '@/components/estimation/margin-insights'
import { exportToCsv } from '@/lib/export'

const STATUSES: Array<PricingStatus | 'all'> = ['all', 'Draft', 'Pending Approval', 'Approved', 'Sent to Customer', 'Accepted', 'Declined', 'Rejected']

const HEALTH: Record<MarginStatus, { label: string; cls: string }> = {
  healthy: { label: 'On target', cls: 'bg-green-50 text-green-700 border-green-200' },
  'below-target': { label: 'Just below target', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200' },
  'at-risk': { label: 'Well below target', cls: 'bg-red-50 text-red-700 border-red-200' },
  'no-target': { label: 'No target set', cls: 'bg-gray-50 text-gray-600 border-gray-200' },
}

const money = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 0 })
const pct = (n: number) => `${n.toFixed(1)}%`

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3">
      <p className="text-sm text-gray-600">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {note && <p className="text-xs text-gray-500 mt-0.5">{note}</p>}
    </div>
  )
}

/** Margins of price quotes (Estimation > Pricing), each against the target margin set on it. */
export default function PricingMarginsPage() {
  const [rows, setRows] = useState<MarginRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<PricingStatus | 'all'>('all')
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await estimationPricingService.findAll('', status === 'all' ? undefined : { status })
      setRows((Array.isArray(data) ? data : []).map(marginRow))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load price quotes')
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q
      ? rows.filter((r) => [r.pricingNumber, r.title, r.customer].some((v) => v.toLowerCase().includes(q)))
      : rows
  }, [rows, search])

  const t = totals(shown)
  const customers = byCustomer(shown)

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pricing margins</h1>
          <p className="text-sm text-gray-600">
            Margin on cost of each price quote, after discount, against the target margin set on the quote. Markups come from{' '}
            <Link href="/estimation/pricing/markup" className="text-blue-600 hover:underline">markup rules</Link>.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="inline-flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white hover:bg-gray-50">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() =>
              exportToCsv(
                'pricing-margins',
                shown.map((r) => ({
                  Quote: r.pricingNumber,
                  Title: r.title,
                  Customer: r.customer,
                  Status: r.status,
                  Cost: r.cost,
                  'Price before tax': r.price,
                  Margin: r.margin,
                  'Margin %': Number(r.marginPercent ?? 0).toFixed(2),
                  'Target %': r.targetPercent ?? '',
                })),
              )
            }
            disabled={!shown.length}
            className="inline-flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Quotes" value={String(t.quotes)} />
        <Tile label="Cost" value={money(t.cost)} />
        <Tile label="Margin" value={money(t.margin)} note={`${pct(t.marginPercent)} on cost`} />
        <Tile label="Below their target" value={String(t.belowTarget)} note={`of ${shown.filter((r) => r.targetPercent !== null).length} with a target`} />
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Quote, title or customer"
            className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as PricingStatus | 'all')} className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white">
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s === 'all' ? 'All statuses' : s}</option>
          ))}
        </select>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>}

      {!loading && !error && shown.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-sm text-gray-600">
          No price quotes yet. Create one under <Link href="/estimation/pricing/add" className="text-blue-600 hover:underline">Pricing</Link>.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
          <section className="bg-white rounded-xl border border-gray-200 p-3 xl:col-span-2 overflow-x-auto">
            <h2 className="font-semibold text-gray-900 mb-2">By quote</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-3">Quote</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Cost</th>
                  <th className="py-2 pr-3 text-right">Margin</th>
                  <th className="py-2 pr-3 text-right">Margin %</th>
                  <th className="py-2 pr-3 text-right">Target</th>
                  <th className="py-2 pr-3" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100">
                    <td className="py-2 pr-3">
                      <Link href={`/estimation/pricing/view/${r.id}`} className="font-medium text-blue-600 hover:underline">{r.pricingNumber}</Link>
                      <div className="text-xs text-gray-500">{r.title}</div>
                    </td>
                    <td className="py-2 pr-3 text-gray-700">{r.customer}</td>
                    <td className="py-2 pr-3 text-gray-700">{r.status}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(r.cost)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(r.margin)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{pct(r.marginPercent)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.targetPercent === null ? '-' : pct(r.targetPercent)}</td>
                    <td className="py-2 pr-3">
                      <span className={`text-xs px-2 py-0.5 rounded border whitespace-nowrap ${HEALTH[r.health].cls}`}>{HEALTH[r.health].label}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="bg-white rounded-xl border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2">By customer</h2>
            <ul className="space-y-2">
              {customers.map((c) => (
                <li key={c.customer} className="flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-gray-900">{c.customer}</div>
                    <div className="text-xs text-gray-500">{c.quotes} quote{c.quotes === 1 ? '' : 's'}, cost {money(c.cost)}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-gray-900">{money(c.margin)}</div>
                    <div className="text-xs text-gray-500">{pct(c.marginPercent)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}
