'use client'

import { FileText } from 'lucide-react'
import type { RfqTabProps } from './rfq-tab'
import { rfqEvents, when } from './rfq-tab'

/** RFQ history assembled from the dates each RFQ records. */
export default function AuditTrail({ rfqs }: RfqTabProps) {
  const events = rfqEvents(rfqs).slice(0, 200)
  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <FileText className="h-8 w-8 text-gray-700" />
          RFQ History
        </h2>
        <p className="text-gray-600 mt-1">Created, sent, quoted, evaluated, awarded: newest first</p>
      </div>
      {events.length === 0 ? (
        <div className="bg-white shadow p-6 text-center text-sm text-gray-500">No RFQ activity yet.</div>
      ) : (
        <div className="bg-white shadow divide-y divide-gray-100">
          {events.map((e, i) => (
            <div key={i} className="flex flex-wrap items-baseline justify-between gap-2 p-3 text-sm">
              <div>
                <span className="font-medium text-gray-900">{e.rfqNumber}</span>
                <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{e.action}</span>
                <p className="text-gray-600">{e.detail}</p>
              </div>
              <span className="text-xs text-gray-500">{when(e.at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
