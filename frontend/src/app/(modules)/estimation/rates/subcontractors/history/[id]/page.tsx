'use client'
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { use } from 'react';

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  estimationResourceRateService,
  type SubcontractorRate,
  type ResourceRateHistoryEntry,
} from '@/services/estimation-resource-rate.service'
import { ArrowLeft, History, Edit2, AlertCircle, Clock } from 'lucide-react'

const COMPANY_ID = 'company-001'

export default function SubcontractorRateHistoryPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter()
  const [rate, setRate] = useState<SubcontractorRate | null>(null)
  const [history, setHistory] = useState<ResourceRateHistoryEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      setNotFound(false)
      try {
        const detail = await estimationResourceRateService.findSubcontractorRateById(COMPANY_ID, params.id)
        if (cancelled) return
        if (!detail) {
          setNotFound(true)
          return
        }
        setRate(detail)
        try {
          const rows = await estimationResourceRateService.getSubcontractorRateHistory(COMPANY_ID, params.id)
          if (!cancelled) setHistory(rows)
        } catch {
          if (!cancelled) setHistory([])
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load subcontractor rate')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [params.id])

  return (
    <div className="p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              Subcontractor Rate History
            </h1>
            <p className="text-sm text-gray-600 mt-1">Rate-change history for this subcontractor</p>
          </div>
        </div>
        {rate && (
          <Button
            onClick={() => router.push('/estimation/rates/subcontractors')}
          >
            <Edit2 />
            Manage Rates
          </Button>
        )}
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading subcontractor rate history…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {notFound && !isLoading && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          Subcontractor rate not found.
        </div>
      )}

      {rate && !isLoading && (
        <>
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Subcontractor</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div>
                <p className="text-xs text-gray-500">Code</p>
                <p className="text-sm font-medium text-gray-900">{rate.subcontractorId || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Name</p>
                <p className="text-sm font-medium text-gray-900">{rate.subcontractorName || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Contact</p>
                <p className="text-sm font-medium text-gray-900">{rate.contactPerson || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Rating</p>
                <p className="text-sm font-medium text-gray-900">
                  {rate.performanceRating != null ? Number(rate.performanceRating ?? 0).toFixed(1) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Phone</p>
                <p className="text-sm font-medium text-gray-900">{rate.phone || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Email</p>
                <p className="text-sm font-medium text-gray-900">{rate.email || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Services</p>
                <p className="text-sm font-medium text-gray-900">
                  {Array.isArray(rate.services) ? (rate.services ?? []).length : 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Status</p>
                <p className="text-sm font-medium text-gray-900">{rate.isActive === false ? 'Inactive' : 'Active'}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200">
            <div className="p-3 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">Change History</h2>
            </div>
            {history.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-gray-500">
                <Clock className="h-5 w-5 text-gray-300 mx-auto mb-2" />
                No rate-change history recorded for this subcontractor.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <DataGrid emptyText={null}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Field</th>
                      <th>Previous</th>
                      <th>New</th>
                      <th>Reason</th>
                      <th>Changed By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h, i) => (
                      <tr key={h.id ?? i}>
                        <td className="text-gray-900">
                          {h.effectiveFrom || h.createdAt || '—'}
                        </td>
                        <td className="text-gray-900">{h.field ?? h.changeType ?? '—'}</td>
                        <td className="text-gray-600">
                          {String(h.previousValue ?? h.previousRate ?? '—')}
                        </td>
                        <td className="font-medium text-gray-900">
                          {String(h.newValue ?? h.newRate ?? '—')}
                        </td>
                        <td className="text-gray-600">{h.reason ?? '—'}</td>
                        <td className="text-gray-600">{h.changedByName ?? h.changedBy ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
