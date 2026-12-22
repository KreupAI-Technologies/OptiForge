'use client'

import { useState } from 'react'
import { Award } from 'lucide-react'
import { procurementRFQService } from '@/services/procurement-rfq.service'
import type { RfqTabProps } from './rfq-tab'
import { money } from './rfq-tab'

/** Received quotes with their evaluation score; buyers score unscored ones here. */
export default function ResponseScoring({ rfqs, reload }: RfqTabProps) {
  const [drafts, setDrafts] = useState<Record<string, { score: string; notes: string }>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const rows = rfqs
    .filter((r) => ['Responses Received', 'Under Evaluation', 'Awarded'].includes(r.status))
    .flatMap((r) =>
      (r.quotes ?? [])
        .filter((q) => q.status !== 'Pending')
        .map((q) => ({ rfq: r, quote: q })),
    )
    .sort((a, b) => (b.quote.evaluationScore ?? -1) - (a.quote.evaluationScore ?? -1))

  const save = async (rfqId: string, quoteId: string) => {
    const d = drafts[quoteId]
    const score = Number(d?.score)
    if (!d || !Number.isFinite(score) || score < 0 || score > 100) {
      setError('Enter a score from 0 to 100.')
      return
    }
    setBusy(quoteId)
    setError(null)
    try {
      await procurementRFQService.evaluateQuote(rfqId, quoteId, score, (d.notes ?? '').trim() || undefined)
      setDrafts(({ [quoteId]: _, ...rest }) => rest)
      reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the score')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <Award className="h-8 w-8 text-purple-600" />
          Response Scoring
        </h2>
        <p className="text-gray-600 mt-1">Score each received quote from 0 to 100; the score is saved on the quote</p>
      </div>
      {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {rows.length === 0 ? (
        <div className="bg-white shadow p-6 text-center text-sm text-gray-500">No quotes received yet.</div>
      ) : (
        <div className="bg-white shadow overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">RFQ</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2">Score</th>
                <th className="px-3 py-2">Notes</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map(({ rfq, quote }) => {
                const editable = rfq.status !== 'Awarded'
                const d = drafts[quote.id]
                return (
                  <tr key={quote.id}>
                    <td className="px-3 py-2 font-medium">{rfq.rfqNumber}</td>
                    <td className="px-3 py-2">{quote.vendorName}</td>
                    <td className="px-3 py-2 text-right">{money(quote.totalAmount, quote.currency || rfq.currency)}</td>
                    <td className="px-3 py-2">
                      {editable ? (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`Score for ${quote.vendorName}`}
                          value={d?.score ?? quote.evaluationScore ?? ''}
                          onChange={(e) => setDrafts((s) => ({ ...s, [quote.id]: { score: e.target.value, notes: s[quote.id]?.notes ?? quote.evaluationNotes ?? '' } }))}
                          className="w-20 rounded border border-gray-300 px-2 py-1"
                        />
                      ) : (
                        quote.evaluationScore ?? '—'
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {editable ? (
                        <input
                          aria-label={`Notes for ${quote.vendorName}`}
                          value={d?.notes ?? quote.evaluationNotes ?? ''}
                          onChange={(e) => setDrafts((s) => ({ ...s, [quote.id]: { score: s[quote.id]?.score ?? String(quote.evaluationScore ?? ''), notes: e.target.value } }))}
                          className="w-full rounded border border-gray-300 px-2 py-1"
                        />
                      ) : (
                        quote.evaluationNotes || '—'
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {editable && d && (
                        <button
                          onClick={() => save(rfq.id, quote.id)}
                          disabled={busy === quote.id}
                          className="rounded bg-purple-600 px-3 py-1 text-white hover:bg-purple-700 disabled:opacity-50"
                        >
                          {busy === quote.id ? 'Saving…' : 'Save'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
