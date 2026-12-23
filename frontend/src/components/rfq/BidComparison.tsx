'use client'

import { DataGrid } from '@/components/data-grid';
import { useState } from 'react'

import type { RfqTabProps } from './rfq-tab'
import { bidsByItem, money } from './rfq-tab'

/** Side-by-side vendor prices and lead times per RFQ line, from received quotes. */
export default function BidComparison({ rfqs }: RfqTabProps) {
  const quoted = rfqs.filter((r) => (r.quotes ?? []).some((q) => q.status !== 'Pending'))
  const [rfqId, setRfqId] = useState('')
  const rfq = quoted.find((r) => r.id === rfqId) ?? quoted[0]
  const items = rfq ? bidsByItem(rfq) : []

  return (
    <div className="space-y-3">
      <div className="bg-white p-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
            Bid Comparison
          </h2>
          <p className="text-gray-600 mt-1">Lowest price and fastest delivery per line</p>
        </div>
        {quoted.length > 0 && (
          <select
            value={rfq?.id ?? ''}
            onChange={(e) => setRfqId(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
            aria-label="RFQ"
          >
            {quoted.map((r) => (
              <option key={r.id} value={r.id}>
                {r.rfqNumber} · {r.title}
              </option>
            ))}
          </select>
        )}
      </div>
      {!rfq ? (
        <div className="bg-white p-3 text-center text-sm text-gray-500">No RFQ has received quotes yet.</div>
      ) : (
        items.map((item) => {
          const low = Math.min(...item.bids.map((b) => b.unitPrice))
          const fast = Math.min(...item.bids.map((b) => b.leadTimeDays))
          return (
            <div key={item.itemCode} className="bg-white p-3">
              <h3 className="font-semibold text-gray-900">
                {item.itemName} <span className="text-sm text-gray-500">({item.quantity} {item.unit})</span>
              </h3>
              {(item.bids ?? []).length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">No vendor quoted this line.</p>
              ) : (
                <DataGrid emptyText={null} className="mt-2">
                  <thead className="text-gray-500">
                    <tr>
                      <th>Vendor</th>
                      <th className="text-right">Unit price</th>
                      <th className="text-right">Lead time</th>
                      <th className="text-right">Line total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(item.bids ?? []).map((b) => (
                      <tr key={b.vendorName} className="border-t">
                        <td>{b.vendorName}</td>
                        <td className={`py-1 text-right ${b.unitPrice === low ? 'font-semibold text-green-700' : ''}`}>{money(b.unitPrice, rfq.currency)}</td>
                        <td className={`py-1 text-right ${b.leadTimeDays === fast ? 'font-semibold text-blue-700' : ''}`}>{b.leadTimeDays} d</td>
                        <td className="text-right">{money(b.totalPrice, rfq.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
