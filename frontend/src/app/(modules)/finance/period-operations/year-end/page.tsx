'use client'

import { useState, useEffect } from 'react'
import { percentOf } from '@/lib/date-text'
import { FinanceService } from '@/services/finance.service'

interface Procedure {
  category: string
  tasks: string[]
}

// What a year-end close involves. The app does not record these tasks as done; period status below is live.
const PROCEDURE_CATALOGUE: Procedure[] = [
  { category: 'Financial Statements', tasks: ['Prepare annual P&L', 'Prepare balance sheet', 'Prepare cash flow statement', 'Notes to accounts'] },
  { category: 'Tax Compliance', tasks: ['Income tax computation', 'GST annual return', 'TDS certificates', 'Tax audit report'] },
  { category: 'Statutory Audit', tasks: ['Fixed assets verification', 'Inventory count', 'Bank confirmations', 'Audit report'] },
  { category: 'Regulatory Filings', tasks: ['ROC filing', 'Annual return', 'Director report', 'KYC compliance'] },
]

export default function YearEndPage() {
  const [close, setClose] = useState<{ year: string; closed: number; total: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const [years, periods] = await Promise.all([
          FinanceService.getFinancialYears(),
          FinanceService.getFinancialPeriods(),
        ])
        const yearList = Array.isArray(years) ? years : []
        const periodList = Array.isArray(periods) ? periods : []
        const currentYear =
          yearList.find((y: any) => y?.isCurrent) || yearList[0]
        const yearPeriods = currentYear
          ? periodList.filter((p: any) => p?.financialYearId === currentYear.id)
          : periodList
        const closed = yearPeriods.filter((p: any) =>
          ['closed', 'locked'].includes(String(p?.status).toLowerCase())
        ).length
        if (active) {
          setClose({
            year: String(currentYear?.yearName ?? currentYear?.name ?? currentYear?.yearCode ?? 'All years'),
            closed,
            total: yearPeriods.length,
          })
        }
      } catch (e: any) {
        if (active) setError(e?.message ?? 'Failed to load year-end data')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Year-End Procedures</h1>
          <p className="text-gray-600 mt-1">Annual closing workflows and compliance</p>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900">Periods closed{close ? `, ${close.year}` : ''}</h3>
          {loading && <p className="mt-1 text-sm text-gray-500">Loading…</p>}
          {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
          {close && (
            <>
              <p className="mt-1 text-sm text-gray-600">
                {close.closed} of {close.total} periods are closed or locked.
              </p>
              <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-primary-600 h-2 rounded-full"
                  style={{ width: `${percentOf(close.closed, close.total)}%` }}
                />
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {PROCEDURE_CATALOGUE.map((proc) => (
            <div key={proc.category} className="bg-white rounded-lg border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{proc.category}</h3>
              <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
                {proc.tasks.map((task) => (
                  <li key={task}>{task}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
