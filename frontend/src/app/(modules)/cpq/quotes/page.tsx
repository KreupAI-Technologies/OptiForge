'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Search, Filter, Download, Plus, Eye, Edit, Copy, Send, CheckCircle, AlertCircle } from 'lucide-react'
import {
  cpqQuoteService,
  Quote,
  QuoteStatus,
  QUOTE_STATUS_STYLE,
  quoteActions,
} from '@/services/cpq/cpq-quote.service'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, useAction, money, day, inputCls } from '@/components/cpq/CpqUi'
import { errorText } from '@/services/cpq/http'

const TABS: { label: string; statuses: QuoteStatus[] | null }[] = [
  { label: 'All Quotes', statuses: null },
  { label: 'Draft', statuses: ['Draft'] },
  { label: 'In Approval', statuses: ['Pending Approval', 'Approved', 'Rejected'] },
  { label: 'Sent', statuses: ['Sent to Customer'] },
  { label: 'Won', statuses: ['Accepted', 'Converted to Order'] },
  { label: 'Lost', statuses: ['Declined', 'Expired', 'Cancelled'] },
]

export default function CPQQuotesPage() {
  const router = useRouter()
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [tab, setTab] = useState(0)
  const [search, setSearch] = useState('')
  // ?search= pre-fills the search (links from the analytics leaderboard).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('search')
    if (q) setSearch(q)
  }, [])
  const [showFilters, setShowFilters] = useState(false)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      setQuotes(await cpqQuoteService.findAll({ fromDate: fromDate || undefined, toDate: toDate || undefined }))
    } catch (err) {
      setLoadError(errorText(err, 'Failed to load quotes'))
      setQuotes([])
    } finally {
      setIsLoading(false)
    }
  }, [fromDate, toDate])

  useEffect(() => {
    load()
  }, [load])

  const { busy, run } = useAction(setNotice, load)

  const inTab = (q: Quote, i: number) => !TABS[i].statuses || TABS[i].statuses!.includes(q.status)
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return quotes.filter(
      (q) =>
        inTab(q, tab) &&
        (!term ||
          [q.quoteNumber, q.customerName, q.name].some((v) => v?.toLowerCase().includes(term))),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, tab, search])

  const totalValue = quotes.reduce((sum, q) => sum + Number(q.totalAmount || 0), 0)
  const won = quotes.filter((q) => q.status === 'Accepted' || q.status === 'Converted to Order')
  const decided = quotes.filter((q) => ['Accepted', 'Converted to Order', 'Declined', 'Expired'].includes(q.status))
  const wonValue = won.reduce((sum, q) => sum + Number(q.totalAmount || 0), 0)
  const winRate = decided.length > 0 ? percentOf(won.length, decided.length) : 0

  const exportCsv = () =>
    exportToCsv(
      'cpq-quotes',
      filtered.map((q) => ({
        quoteNumber: q.quoteNumber,
        version: q.version,
        customer: q.customerName ?? '',
        name: q.name ?? '',
        status: q.status,
        quoteDate: q.quoteDate,
        expires: q.expirationDate ?? '',
        currency: q.currency,
        total: Number(q.totalAmount),
        discountPct: Number(q.discountPercentage),
        marginPct: Number(q.marginPercentage ?? 0),
      })),
    )

  const copy = async (q: Quote) => {
    try {
      const created = await cpqQuoteService.duplicate(q.id)
      router.push(`/cpq/quotes/view/${created.id}`)
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    }
  }

  return (
    <div className="p-3">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading quotes…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`px-4 py-2 border rounded-lg flex items-center gap-2 ${showFilters ? 'bg-blue-50 border-blue-300 text-blue-700' : 'text-gray-700 bg-white border-gray-300 hover:bg-gray-50'}`}
          >
            <Filter className="h-4 w-4" />
            Filter
          </button>
          <Button
            variant="outline"
            onClick={exportCsv}
            disabled={!filtered.length}
          >
            <Download />
            Export
          </Button>
          <Button
            onClick={() => router.push('/cpq/quotes/create')}
          >
            <Plus />
            New Quote
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="mb-3 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
          <label className="text-sm text-gray-700">
            Quote date from
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
          </label>
          <label className="text-sm text-gray-700">
            to
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
          </label>
          <Button
            variant="outline"
            onClick={() => {
              setFromDate('')
              setToDate('')
            }}
          >
            Clear
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <Stat label="Total Quotes" value={String(quotes.length)} hint="All quotes" tone="blue" />
        <Stat label="Won" value={String(won.length)} hint={`${money(wonValue)} value`} tone="green" />
        <Stat label="Win Rate" value={`${winRate}%`} hint="Won of decided quotes" tone="purple" />
        <Stat label="Total Value" value={money(totalValue)} hint="All quotes" tone="orange" />
      </div>

      <div className="mb-2 flex flex-wrap gap-3">
        {TABS.map((t, i) => (
          <button
            key={t.label}
            onClick={() => setTab(i)}
            className={`px-4 py-2 border rounded-lg text-sm ${tab === i ? 'bg-blue-100 text-blue-700 border-blue-200 font-medium' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          >
            {t.label} ({quotes.filter((q) => inTab(q, i)).length})
          </button>
        ))}
      </div>

      <div className="mb-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quotes by number, customer, or name..."
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Quote Number</th>
                <th>Customer</th>
                <th>Name</th>
                <th className="text-right">Value</th>
                <th className="text-center">Quote Date</th>
                <th className="text-center">Expires</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">
                    No quotes found.
                  </td>
                </tr>
              )}
              {filtered.map((quote) => {
                const can = quoteActions(quote.status)
                return (
                  <tr key={quote.id}>
                    <td>
                      <div className="font-medium text-blue-600">{quote.quoteNumber}</div>
                      <div className="text-xs text-gray-500">v{quote.version}</div>
                    </td>
                    <td className="text-gray-900">{quote.customerName}</td>
                    <td>
                      <div className="text-gray-900 max-w-xs truncate">{quote.name}</div>
                    </td>
                    <td className="text-right font-semibold text-gray-900">
                      {money(quote.totalAmount, quote.currency)}
                    </td>
                    <td className="text-center text-gray-700">{day(quote.quoteDate)}</td>
                    <td className="text-center text-gray-700">
                      {day(quote.expirationDate)}
                      <div className="text-gray-500">({quote.validityDays} days)</div>
                    </td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 inline-flex items-center gap-1 text-xs leading-5 font-semibold rounded border ${QUOTE_STATUS_STYLE[quote.status] ?? ''}`}>
                        {quote.status === 'Accepted' && <CheckCircle className="h-3 w-3" />}
                        {quote.status}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => router.push(`/cpq/quotes/view/${quote.id}`)}
                          className="h-7 w-7"
                          aria-label="View"
                          title="View"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => router.push(`/cpq/quotes/create?id=${quote.id}`)}
                          disabled={!can.edit}
                          className="h-7 w-7"
                          aria-label="Edit"
                          title={can.edit ? 'Edit' : 'Only drafts can be edited'}
                        >
                          <Edit />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => copy(quote)}
                          className="h-7 w-7"
                          aria-label="Copy"
                          title="Copy into a new draft"
                        >
                          <Copy />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            run(`send-${quote.id}`, () => cpqQuoteService.sendToCustomer(quote.id), `Quote ${quote.quoteNumber} sent to the customer`)
                          }
                          disabled={!can.send || busy === `send-${quote.id}`}
                          className="h-7 w-7"
                          aria-label="Send"
                          title={can.send ? 'Send to customer' : 'Not sendable in this status'}
                        >
                          <Send />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: 'blue' | 'green' | 'purple' | 'orange' }) {
  const cls = {
    blue: 'bg-primary-50 border-blue-200 text-blue-900',
    green: 'bg-green-50 border-green-200 text-green-900',
    purple: 'bg-primary-50 border-purple-200 text-purple-900',
    orange: 'bg-orange-50 border-orange-200 text-orange-900',
  }[tone]
  return (
    <div className={`rounded-lg p-3 border ${cls}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium opacity-80">{label}</p>
          <p className="text-xl font-semibold mt-1">{value}</p>
          <p className="text-xs opacity-80 mt-1">{hint}</p>
        </div>
        <FileText className="h-5 w-5 opacity-60" />
      </div>
    </div>
  )
}
