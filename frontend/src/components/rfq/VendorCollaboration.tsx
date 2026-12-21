'use client'

import { Users } from 'lucide-react'
import type { RfqTabProps } from './rfq-tab'
import { when } from './rfq-tab'

/** Where each invited vendor stands on each open RFQ: invited, sent, quoted. */
export default function VendorCollaboration({ rfqs }: RfqTabProps) {
  const rows = rfqs
    .filter((r) => !['Cancelled', 'Expired'].includes(r.status))
    .flatMap((r) =>
      (r.invitedVendors ?? []).map((v) => {
        const quote = (r.quotes ?? []).find((q) => q.vendorId === v.vendorId)
        return {
          key: `${r.id}-${v.vendorId}`,
          rfq: r.rfqNumber,
          deadline: r.responseDeadline,
          vendor: v.vendorName,
          email: v.email,
          sentAt: v.sentAt,
          quote: quote ? `${quote.status}${quote.receivedAt ? ` · ${when(quote.receivedAt)}` : ''}` : v.sentAt ? 'Awaiting quote' : 'Not sent',
        }
      }),
    )

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <Users className="h-8 w-8 text-blue-600" />
          Vendor Collaboration
        </h2>
        <p className="text-gray-600 mt-1">Invited vendors on open RFQs and whether they have quoted</p>
      </div>
      {rows.length === 0 ? (
        <div className="bg-white shadow p-6 text-center text-sm text-gray-500">No vendors invited on open RFQs.</div>
      ) : (
        <div className="bg-white shadow overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">RFQ</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Sent</th>
                <th className="px-3 py-2">Deadline</th>
                <th className="px-3 py-2">Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-3 py-2 font-medium">{r.rfq}</td>
                  <td className="px-3 py-2">
                    {r.vendor}
                    {r.email && <div className="text-xs text-gray-500">{r.email}</div>}
                  </td>
                  <td className="px-3 py-2">{when(r.sentAt)}</td>
                  <td className="px-3 py-2">{r.deadline || '—'}</td>
                  <td className="px-3 py-2">{r.quote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
