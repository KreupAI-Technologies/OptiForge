'use client'

import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import {
  TrendingUp,
  Banknote,
  Package,
  CreditCard,
  BarChart3,
  PieChart,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { companyCurrency } from '@/lib/currency';

interface KPI {
  label: string
  value: string | number
  icon: any
}

export default function KPIDashboardPage() {
  const [kpis, setKpis] = useState<KPI[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const dash = (await FinanceService.getAdvancedDashboard()) || {}
        const generalLedger = dash.generalLedger || {}
        const compliance = dash.compliance || {}
        const treasury = dash.treasury || {}
        const cashForecast = dash.cashForecast || {}

        const num = (v: any): number => (typeof v === 'number' && isFinite(v) ? v : 0)
        const fmt = (v: number): string =>
          new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: companyCurrency(),
            minimumFractionDigits: 0,
            notation: 'compact',
          }).format(v)

        const cashPosition = num(treasury.cashPosition)
        const openReceivable = num(compliance.openReceivable)
        const openPayable = num(compliance.openPayable)
        const netProjected = num(cashForecast.netProjected)
        const totalDebit = num(generalLedger.totalDebit)
        const totalCredit = num(generalLedger.totalCredit)
        const postedJournalCount = num(generalLedger.postedJournalCount)

        const built: KPI[] = [
          { label: 'Cash Position', value: fmt(cashPosition), icon: Banknote },
          { label: 'Open Receivable', value: fmt(openReceivable), icon: TrendingUp },
          { label: 'Open Payable', value: fmt(openPayable), icon: CreditCard },
          { label: 'Net Cash Forecast', value: fmt(netProjected), icon: Activity },
          { label: 'Total Debit', value: fmt(totalDebit), icon: BarChart3 },
          { label: 'Total Credit', value: fmt(totalCredit), icon: PieChart },
          { label: 'Posted Journals', value: postedJournalCount, icon: Package },
        ]
        if (mounted) setKpis(built)
      } catch (e: any) {
        if (mounted) {
          setError(e?.message || 'Failed to load KPI dashboard')
          setKpis([])
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  return (
    <div className="p-3">
      <div className="w-full space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Financial KPI Dashboard</h1>
            <p className="text-gray-600 mt-1">Cash, receivables, payables and the ledger as they stand now</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {kpis.map((kpi, idx) => {
            const Icon = kpi.icon

            return (
              <div key={idx} className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>

                <div className="mb-2">
                  <p className="text-sm text-gray-600 mb-1">{kpi.label}</p>
                  <p className="text-xl font-semibold text-gray-900">{kpi.value}</p>
                </div>

              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
