'use client'

import { DataGrid } from '@/components/data-grid';
import Link from 'next/link'

import type { RfqTabProps } from './rfq-tab'
import { money, when } from './rfq-tab'

const STAGES = ['Draft', 'Sent', 'Responses Received', 'Under Evaluation', 'Awarded'] as const

/** RFQs by stage, and the awards made (who approved which vendor, PO raised). */
export default function ApprovalWorkflow({ rfqs }: RfqTabProps) {
  const awarded = rfqs.filter((r) => r.status === 'Awarded')
  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
          RFQ Pipeline and Awards
        </h2>
        <p className="text-gray-600 mt-1">Where each RFQ is, and who awarded which vendor</p>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {STAGES.map((s) => (
          <div key={s} className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-xs text-gray-500">{s}</p>
            <p className="text-xl font-semibold text-gray-900">{rfqs.filter((r) => r.status === s).length}</p>
          </div>
        ))}
      </div>
      {awarded.length === 0 ? (
        <div className="bg-white p-3 text-center text-sm text-gray-500">No RFQ has been awarded yet.</div>
      ) : (
        <div className="bg-white overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead className="text-gray-500">
              <tr>
                <th>RFQ</th>
                <th>Vendor</th>
                <th className="text-right">Quote total</th>
                <th>Awarded</th>
                <th>By</th>
                <th>PO</th>
              </tr>
            </thead>
            <tbody>
              {awarded.map((r) => {
                const q = (r.quotes ?? []).find((x) => x.id === r.awardedQuoteId || x.vendorId === r.awardedVendorId)
                return (
                  <tr key={r.id}>
                    <td className="font-medium">{r.rfqNumber}</td>
                    <td>{r.awardedVendorName ?? '—'}</td>
                    <td className="text-right">{q ? money(q.totalAmount, q.currency || r.currency) : '—'}</td>
                    <td>{when(r.awardedAt)}</td>
                    <td>{r.awardedByName ?? '—'}</td>
                    <td>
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
          </DataGrid>
        </div>
      )}
    </div>
  )
}
