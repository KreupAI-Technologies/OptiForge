'use client'

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import {
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Calendar,
  BarChart3,
  Download,
  Filter,
  Clock,
  AlertCircle,
  CheckCircle
} from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { toCsv } from '@/lib/csv';

interface ExchangeRate {
  id: string
  fromCurrency: string
  toCurrency: string
  rate: number
  previousRate: number
  change: number
  changePercent: number
  effectiveDate: string
  source: string
  type: 'spot' | 'forward' | 'historical'
}

interface RateFormState {
  fromCurrency: string
  toCurrency: string
  rate: string
  effectiveDate: string
  source: string
  type: ExchangeRate['type']
}

const EMPTY_RATE_FORM: RateFormState = {
  fromCurrency: '',
  toCurrency: '',
  rate: '',
  effectiveDate: new Date().toISOString().slice(0, 10),
  source: '',
  type: 'spot',
}

export default function ExchangeRatesPage() {
  const [selectedPair, setSelectedPair] = useState('USD-INR')
  const [rateType, setRateType] = useState('spot')
  const [isExporting, setIsExporting] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)

  const [exchangeRates, setExchangeRates] = useState<ExchangeRate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Add / edit modal state
  const [showRateModal, setShowRateModal] = useState(false)
  const [editingRateId, setEditingRateId] = useState<string | null>(null)
  const [rateForm, setRateForm] = useState<RateFormState>(EMPTY_RATE_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const loadExchangeRates = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await FinanceService.getExchangeRates()
      const mapped: ExchangeRate[] = (Array.isArray(data) ? data : []).map((r: any) => {
        const rate = Number(r?.rate) || 0
        const previousRate = Number(r?.previousRate) || 0
        const change = previousRate ? rate - previousRate : 0
        const changePercent = previousRate ? (change / previousRate) * 100 : 0
        return {
          id: String(r?.id ?? ''),
          fromCurrency: r?.fromCurrency ?? '',
          toCurrency: r?.toCurrency ?? '',
          rate,
          previousRate,
          change,
          changePercent,
          effectiveDate: r?.effectiveDate ? String(r.effectiveDate).slice(0, 10) : '',
          source: r?.source ?? '',
          type: (r?.type as ExchangeRate['type']) ?? 'spot',
        }
      })
      setExchangeRates(mapped)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load exchange rates')
      setExchangeRates([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadExchangeRates()
  }, [loadExchangeRates])

  const openAddRateModal = () => {
    setEditingRateId(null)
    setRateForm({ ...EMPTY_RATE_FORM, type: (rateType as ExchangeRate['type']) || 'spot' })
    setFormError(null)
    setShowRateModal(true)
  }

  const openEditRateModal = (rate: ExchangeRate) => {
    setEditingRateId(rate.id)
    setRateForm({
      fromCurrency: rate.fromCurrency,
      toCurrency: rate.toCurrency,
      rate: String(rate.rate),
      effectiveDate: rate.effectiveDate || new Date().toISOString().slice(0, 10),
      source: rate.source,
      type: rate.type,
    })
    setFormError(null)
    setShowRateModal(true)
  }

  const handleSubmitRate = async () => {
    if (!rateForm.fromCurrency.trim() || !rateForm.toCurrency.trim() || !rateForm.rate) {
      setFormError('From currency, to currency and rate are required.')
      return
    }
    const payload = {
      fromCurrency: (rateForm.fromCurrency ?? '').trim().toUpperCase(),
      toCurrency: (rateForm.toCurrency ?? '').trim().toUpperCase(),
      rate: Number(rateForm.rate),
      effectiveDate: rateForm.effectiveDate,
      source: (rateForm.source ?? '').trim(),
      type: rateForm.type,
    }
    setSubmitting(true)
    setFormError(null)
    try {
      if (editingRateId) {
        await FinanceService.updateExchangeRate(editingRateId, payload)
      } else {
        await FinanceService.createExchangeRate(payload)
      }
      setShowRateModal(false)
      await loadExchangeRates()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save exchange rate')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteRate = async (rate: ExchangeRate) => {
    if (!window.confirm(`Delete exchange rate ${rate.fromCurrency}/${rate.toCurrency}?`)) return
    setError(null)
    try {
      await FinanceService.deleteExchangeRate(rate.id)
      await loadExchangeRates()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete exchange rate')
    }
  }

  const appreciatingCurrencies = exchangeRates.filter(r => r.change > 0).length
  const depreciatingCurrencies = exchangeRates.filter(r => r.change < 0).length
  const latestEffective = exchangeRates.reduce((max, r) => (r.effectiveDate > max ? r.effectiveDate : max), '')

  // Handler: Export the rates on screen to CSV (stored values only)
  const handleExportRates = () => {
    if (exchangeRates.length === 0) {
      alert('No exchange rates available to export.')
      return
    }
    setIsExporting(true)
    try {
      const header = ['Currency Pair', 'Rate', 'Previous Rate', 'Change', 'Change %', 'Effective Date', 'Source', 'Rate Type']
      const rows = exchangeRates.map(rate => [
        `${rate.fromCurrency}/${rate.toCurrency}`,
        Number(rate.rate ?? 0).toFixed(4),
        rate.previousRate ? Number(rate.previousRate ?? 0).toFixed(4) : '',
        rate.previousRate ? Number(rate.change ?? 0).toFixed(4) : '',
        rate.previousRate ? Number(rate.changePercent ?? 0).toFixed(2) : '',
        rate.effectiveDate ? new Date(rate.effectiveDate).toISOString().slice(0, 10) : '',
        rate.source,
        rate.type,
      ])
      const blob = new Blob([toCsv([header, ...rows])], { type: 'text/csv;charset=utf-8;' })
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      link.setAttribute('href', url)
      link.setAttribute('download', `exchange-rates-${new Date().toISOString().slice(0, 10)}.csv`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (error) {
      alert(`Export failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    } finally {
      setIsExporting(false)
    }
  }

  // Handler: Refresh rates from backend (re-fetch latest persisted rates)
  const handleUpdateRates = async () => {
    setIsUpdating(true)
    try {
      await loadExchangeRates()
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Exchange Rate Management</h1>
            <p className="text-gray-600 mt-1">Monitor and manage foreign exchange rates</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleExportRates}
              disabled={isExporting}
            >
              <Download className={`h-5 w-5 ${isExporting ? 'animate-bounce' : ''}`} />
              {isExporting ? 'Exporting...' : 'Export Rates'}
            </Button>
            <Button
              onClick={handleUpdateRates}
              disabled={isUpdating}
            >
              <RefreshCw className={`h-5 w-5 ${isUpdating ? 'animate-spin' : ''}`} />
              {isUpdating ? 'Updating...' : 'Update Rates'}
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Currency Pairs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{exchangeRates.length}</p>
                <p className="text-xs text-gray-600 mt-1">Active rates</p>
              </div>
              <BarChart3 className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Appreciating</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{appreciatingCurrencies}</p>
                <p className="text-xs text-gray-600 mt-1">Currencies up</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Depreciating</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{depreciatingCurrencies}</p>
                <p className="text-xs text-gray-600 mt-1">Currencies down</p>
              </div>
              <TrendingDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-purple-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-purple-600">Latest Effective Date</p>
                <p className="text-sm font-semibold text-purple-900 mt-1">
                  {latestEffective ? dateText(latestEffective, 'en-IN') : '—'}
                </p>
              </div>
              <Clock className="h-5 w-5 text-purple-600" />
            </div>
          </div>
        </div>

        {/* Loading / Error states */}
        {loading && (
          <div className="bg-white rounded-lg border border-gray-200 p-3 text-center text-gray-500">
            Loading exchange rates...
          </div>
        )}
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3">
            {error}
          </div>
        )}

        {/* Current Rates */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="p-3 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Current Exchange Rates</h2>
              <div className="flex items-center gap-2">
                <Button
                  onClick={openAddRateModal}
                >
                  Add Rate
                </Button>
                <Filter className="h-4 w-4 text-gray-400" />
                <select
                  value={rateType}
                  onChange={(e) => setRateType(e.target.value)}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="spot">Spot Rates</option>
                  <option value="forward">Forward Rates</option>
                  <option value="historical">Historical Rates</option>
                </select>
              </div>
            </div>
          </div>

          <div className="p-3">
            {!loading && exchangeRates.length === 0 && (
              <p className="text-center text-gray-500 py-3">No exchange rates found.</p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {exchangeRates.map((rate) => (
                <div
                  key={rate.id}
                  className="border-2 border-gray-200 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-xs text-gray-600">Exchange Rate</p>
                      <p className="text-xl font-semibold text-gray-900">{rate.fromCurrency}/{rate.toCurrency}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${rate.change >= 0 ? 'bg-green-100' : 'bg-red-100'}`}>
                        {rate.change >= 0 ? (
                          <TrendingUp className="h-4 w-4 text-green-600" />
                        ) : (
                          <TrendingDown className="h-4 w-4 text-red-600" />
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditRateModal(rate)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteRate(rate)}
                      className="text-red-700"
                    >
                      Delete
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-semibold text-gray-900">{Number(rate.rate ?? 0).toFixed(4)}</span>
                      <span className={`text-sm font-semibold ${rate.change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {rate.change >= 0 ? '+' : ''}{Number(rate.change ?? 0).toFixed(4)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Change:</span>
                      <span className={`font-semibold ${rate.changePercent >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {rate.changePercent >= 0 ? '+' : ''}{Number(rate.changePercent ?? 0).toFixed(2)}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Previous:</span>
                      <span className="font-medium text-gray-900">{Number(rate.previousRate ?? 0).toFixed(4)}</span>
                    </div>

                    <div className="pt-3 border-t border-gray-200">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Source: {rate.source}</span>
                        <span className="text-gray-500">{dateText(rate.effectiveDate, 'en-IN')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {showRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white p-3">
            <h3 className="mb-2 text-sm font-semibold text-gray-900">
              {editingRateId ? 'Edit Exchange Rate' : 'Add Exchange Rate'}
            </h3>
            {formError && (
              <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            )}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">From Currency</label>
                  <input
                    type="text"
                    value={rateForm.fromCurrency}
                    onChange={(e) => setRateForm({ ...rateForm, fromCurrency: e.target.value })}
                    placeholder="USD"
                    className="h-8 w-full uppercase rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">To Currency</label>
                  <input
                    type="text"
                    value={rateForm.toCurrency}
                    onChange={(e) => setRateForm({ ...rateForm, toCurrency: e.target.value })}
                    placeholder="INR"
                    className="h-8 w-full uppercase rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Rate</label>
                <input
                  type="number"
                  step="0.0001"
                  value={rateForm.rate}
                  onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Effective Date</label>
                  <input
                    type="date"
                    value={rateForm.effectiveDate}
                    onChange={(e) => setRateForm({ ...rateForm, effectiveDate: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Type</label>
                  <select
                    value={rateForm.type}
                    onChange={(e) => setRateForm({ ...rateForm, type: e.target.value as ExchangeRate['type'] })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="spot">Spot</option>
                    <option value="forward">Forward</option>
                    <option value="historical">Historical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Source</label>
                <input
                  type="text"
                  value={rateForm.source}
                  onChange={(e) => setRateForm({ ...rateForm, source: e.target.value })}
                  placeholder="RBI"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowRateModal(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitRate}
                disabled={submitting}
              >
                {submitting ? 'Saving...' : editingRateId ? 'Update Rate' : 'Add Rate'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
