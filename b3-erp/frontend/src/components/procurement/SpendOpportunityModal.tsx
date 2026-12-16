'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ModalWrapper } from '@/components/ui/ModalWrapper'
import { procurementSavingsService } from '@/services/procurement-savings.service'

export interface SpendOpportunityDetail {
  id: string
  category: string
  type: string
  description?: string
  potential: number
  difficulty: string
  timeframe: string
  impact: string
  status: string
}

const TYPE_TO_INITIATIVE: Record<string, string> = {
  consolidation: 'volume-consolidation',
  renegotiation: 'supplier-negotiation',
  contract: 'price-reduction',
  maverick: 'process-improvement',
}

/**
 * Details of a spend-analysis savings opportunity, with the option to start
 * tracking it as a savings initiative in the savings tracker.
 */
export function SpendOpportunityModal({
  opportunity,
  onClose,
}: {
  opportunity: SpendOpportunityDetail | null
  onClose: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const o = opportunity

  const track = async () => {
    if (!o) return
    setBusy(true)
    setError(null)
    try {
      await procurementSavingsService.createInitiative({
        title: o.description || `${o.type} - ${o.category}`,
        description: o.description,
        category: o.category,
        type: TYPE_TO_INITIATIVE[o.type] ?? 'price-reduction',
        targetSavings: Math.round(o.potential),
        actualSavings: 0,
        status: 'active',
      })
      router.push('/procurement/savings-tracker')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create the savings initiative')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalWrapper
      isOpen={!!o}
      onClose={onClose}
      title={o ? `${o.type} opportunity` : ''}
      description={o?.category}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Close</button>
          <button onClick={track} disabled={busy} className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50">
            {busy ? 'Creating…' : 'Track as savings initiative'}
          </button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {o && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="col-span-2">
            <dt className="text-gray-500">Description</dt>
            <dd>{o.description || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Potential savings</dt>
            <dd className="font-semibold text-green-700">${Math.round(o.potential).toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Timeframe</dt>
            <dd>{o.timeframe || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Effort</dt>
            <dd>{o.difficulty}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Impact</dt>
            <dd>{o.impact}</dd>
          </div>
        </dl>
      )}
    </ModalWrapper>
  )
}
