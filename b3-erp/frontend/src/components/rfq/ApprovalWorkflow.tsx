'use client'

import Link from 'next/link'
import { GitBranch } from 'lucide-react'
import type { RfqTabProps } from './rfq-tab'
import { money, when } from './rfq-tab'

const STAGES = ['Draft', 'Sent', 'Responses Received', 'Under Evaluation', 'Awarded'] as const

/** RFQs by stage, and the awards made (who approved which vendor, PO raised). */
export default function ApprovalWorkflow({ rfqs }: RfqTabProps) {
  const awarded = rfqs.filter((r) => r.status === 'Awarded')
  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <GitBranch className="h-8 w-8 text-indigo-600" />
          RFQ Pipeline and Awards
        </h2>
        <p className="text-gray-600 mt-1">Where each RFQ is, and who awarded which vendor</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {STAGES.map((s) => (
          <div key={s} className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-xs text-gray-500">{s}</p>
            <p className="text-2xl font-bold text-gray-900">{rfqs.filter((r) => r.status === s).length}</p>
          </div>
        ))}
      </div>
      {awarded.length === 0 ? (
        <div className="bg-white shadow p-6 text-center text-sm text-gray-500">No RFQ has been awarded yet.</div>
      ) : (
        <div className="bg-white shadow overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">RFQ</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2 text-right">Quote total</th>
                <th className="px-3 py-2">Awarded</th>
                <th className="px-3 py-2">By</th>
                <th className="px-3 py-2">PO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {awarded.map((r) => {
                const q = (r.quotes ?? []).find((x) => x.id === r.awardedQuoteId || x.vendorId === r.awardedVendorId)
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-medium">{r.rfqNumber}</td>
                    <td className="px-3 py-2">{r.awardedVendorName ?? '—'}</td>
                    <td className="px-3 py-2 text-right">{q ? money(q.totalAmount, q.currency || r.currency) : '—'}</td>
                    <td className="px-3 py-2">{when(r.awardedAt)}</td>
                    <td className="px-3 py-2">{r.awardedByName ?? '—'}</td>
                    <td className="px-3 py-2">
                      {r.convertedToPOId ? (
                        <Link className="text-blue-600 hover:underline" href={`/procurement/purchase-orders/view/${r.convertedToPOId}`}>
                          {r.convertedToPONumber ?? 'View'}
                        </Link>
                      ) : (
                        '—'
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
