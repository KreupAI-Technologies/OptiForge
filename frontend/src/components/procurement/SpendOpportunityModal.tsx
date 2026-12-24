'use client'

import { Button } from '@/components/ui/button';
import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ModalWrapper } from '@/components/ui/ModalWrapper'
import { procurementSavingsService } from '@/services/procurement-savings.service'
import { currencySign } from '@/lib/currency';

export interface SpendOpportunityDetail {
  id: string
  category: string
  type: string
  description?: string
  potential: number
  difficulty: string
  timeframe: string
  impact: string
  status: string; currency?: string;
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
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={track} disabled={busy}>
            {busy ? 'Creating…' : 'Track as savings initiative'}
          </Button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {o && (
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div className="col-span-2">
            <dt className="text-gray-500">Description</dt>
            <dd>{o.description || '—'}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Potential savings</dt>
            <dd className="font-semibold text-green-700">{currencySign(o.currency)}{Math.round(o.potential).toLocaleString()}</dd>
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
