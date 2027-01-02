'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { ArrowLeft, TrendingUp, Calendar, Banknote, BarChart3 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { ForecastDto, salesConfigService } from '@/services/sales-config.service'
import { compactMoney } from '@/lib/currency';

/** The server looks three months ahead. */
const AHEAD = [
  { value: 1, label: 'Next month' },
  { value: 2, label: 'Next 2 months' },
  { value: 3, label: 'Next 3 months' },
]

export default function ForecastPage() {
  const router = useRouter()
  const [monthsAhead, setMonthsAhead] = useState(3)
  const [rows, setRows] = useState<ForecastDto[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    salesConfigService
      .getForecast()
      .then((r) => !cancelled && setRows(r ?? []))
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : 'Failed to load forecast'))
      .finally(() => !cancelled && setIsLoading(false))
    return () => { cancelled = true }
  }, [])

  const past = rows.filter((r) => !r.isForecast)
  const ahead = rows.filter((r) => r.isForecast).slice(0, monthsAhead)
  const next = ahead[0]
  const forecastTotal = ahead.reduce((s, r) => s + (Number(r.predicted) || 0), 0)
  // The same number of full months before the current one (the last past row is the current month).
  const before = past.slice(0, -1).slice(-ahead.length)
  const beforeTotal = before.reduce((s, r) => s + (Number(r.actual) || 0), 0)
  const change = beforeTotal > 0 ? ((forecastTotal - beforeTotal) / beforeTotal) * 100 : null
  const shown = [...past, ...ahead]
  const top = Math.max(1, ...shown.flatMap((r) => [Number(r.actual) || 0, Number(r.predicted) || 0]))

  return (
    <div className="p-3">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Sales Forecast</h1>
            <p className="text-sm text-gray-600 mt-1">Worked out from booked sales orders, net of tax</p>
          </div>
        </div>
        <select
          value={monthsAhead}
          onChange={(e) => setMonthsAhead(Number(e.target.value))}
          aria-label="How far ahead"
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          {AHEAD.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {loadError && (
        <div className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">{next ? `Forecast for ${next.period}` : 'Next month'}</p>
            <Calendar className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold">{compactMoney(Number(next?.predicted) || 0)}</p>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">
              {ahead.length > 1 ? `${ahead[0].period} to ${ahead[ahead.length - 1].period}` : 'Chosen period'}
            </p>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold">{compactMoney(forecastTotal)}</p>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">Against the months before</p>
            <TrendingUp className={`h-4 w-4 text-gray-400 ${change !== null && change < 0 ? 'rotate-180' : ''}`} />
          </div>
          <p className="text-xl font-semibold">{change === null ? 'No sales to compare' : `${change > 0 ? '+' : ''}${change.toFixed(1)}%`}</p>
          {before.length > 0 && (
            <p className="text-xs text-gray-600 mt-1">
              {before.length > 1 ? `${before[0].period} to ${before[before.length - 1].period}` : before[0].period}: {compactMoney(beforeTotal)}
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-gray-900">Revenue by month</h2>
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-blue-500" />Booked</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-purple-500" />Expected</span>
          </div>
        </div>
        {isLoading ? (
          <p className="py-6 text-center text-sm text-gray-500">Loading...</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">No sales orders yet, so there is nothing to forecast from.</p>
        ) : (
          <div className="space-y-2">
            {shown.map((r) => (
              <div key={r.period} className="flex items-center gap-3 text-sm">
                <span className="w-16 font-medium text-gray-700">{r.period}</span>
                <div className="flex-1 space-y-1">
                  {!r.isForecast && (
                    <div className="h-2 rounded-full bg-gray-100">
                      <div className="h-2 rounded-full bg-blue-500" style={{ width: `${((Number(r.actual) || 0) / top) * 100}%` }} />
                    </div>
                  )}
                  <div className="h-2 rounded-full bg-gray-100">
                    <div className="h-2 rounded-full bg-purple-500" style={{ width: `${((Number(r.predicted) || 0) / top) * 100}%` }} />
                  </div>
                </div>
                <span className="w-24 text-right font-medium text-blue-600">{r.isForecast ? '' : compactMoney(Number(r.actual) || 0)}</span>
                <span className="w-24 text-right font-medium text-purple-600">{compactMoney(Number(r.predicted) || 0)}</span>
                <span className="w-20 text-right text-gray-600">{r.isForecast ? 'Forecast' : `${r.orders} ${Number(r.orders) === 1 ? 'order' : 'orders'}`}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-900">
          <BarChart3 className="h-4 w-4 text-gray-400" />
          How the forecast is made
        </h3>
        <p className="text-sm text-gray-600">
          The months ahead continue the straight-line trend of booked orders over the last six months. For a past
          month, the expected figure is the average of the three months before it.
        </p>
      </div>
    </div>
  )
}
