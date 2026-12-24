'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { FinanceService } from '@/services/finance.service'
import { exportToCsv } from '@/lib/export'
import {
  Building2,
  PieChart,
  Banknote,
  TrendingUp,
  Download,
  RefreshCw,
} from 'lucide-react'
import { companyCurrency } from '@/lib/currency';

interface ConsolidatedEntity {
  name: string
  revenue: number
  expenses: number
  assets: number
  liabilities: number
  equity: number
  netIncome: number
}

export default function FinancialConsolidationPage() {
  const [entities, setEntities] = useState<ConsolidatedEntity[]>([])
  const [eliminations, setEliminations] = useState({ revenue: 0, expenses: 0, assets: 0, liabilities: 0 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await FinanceService.getConsolidation()
        const byType: any[] = Array.isArray(data?.balancesByType) ? data.balancesByType : []

        // Group balances into a single consolidated group entity by account type.
        const sumType = (predicate: (t: string) => boolean) =>
          byType
            .filter((b) => predicate(String(b.type || '').toUpperCase()))
            .reduce((s, b) => s + (Number(b.balance) || 0), 0)

        const revenue = sumType((t) => t.includes('REVENUE') || t.includes('INCOME'))
        const expenses = sumType((t) => t.includes('EXPENSE'))
        const assets = sumType((t) => t.includes('ASSET'))
        const liabilities = sumType((t) => t.includes('LIABILIT'))
        const equity = sumType((t) => t.includes('EQUITY'))

        const entity: ConsolidatedEntity = {
          name: 'Consolidated Group',
          revenue,
          expenses,
          assets,
          liabilities,
          equity,
          netIncome: revenue - expenses,
        }

        const ic = data?.intercompany ?? {}
        setEliminations({
          revenue: 0,
          expenses: 0,
          assets: Number(ic.openReceivable) || 0,
          liabilities: Number(ic.openPayable) || 0,
        })
        setEntities(revenue || expenses || assets || liabilities || equity ? [entity] : [])
      } catch (e: any) {
        setError(e?.message || 'Failed to load consolidation')
        setEntities([])
        setEliminations({ revenue: 0, expenses: 0, assets: 0, liabilities: 0 })
      } finally {
        setLoading(false)
      }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const consolidated = {
    revenue: entities.reduce((sum, e) => sum + (Number(e.revenue) || 0), 0) - eliminations.revenue,
    expenses: entities.reduce((sum, e) => sum + (Number(e.expenses) || 0), 0) - eliminations.expenses,
    assets: entities.reduce((sum, e) => sum + (Number(e.assets) || 0), 0) - eliminations.assets,
    liabilities: entities.reduce((sum, e) => sum + (Number(e.liabilities) || 0), 0) - eliminations.liabilities,
    equity: entities.reduce((sum, e) => sum + (Number(e.equity) || 0), 0),
    netIncome: entities.reduce((sum, e) => sum + (Number(e.netIncome) || 0), 0) - (eliminations.revenue - eliminations.expenses)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0,
      notation: 'compact',
      compactDisplay: 'short'
    }).format(amount)
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Financial Consolidation</h1>
            <p className="text-gray-600 mt-1">Consolidated financial statements for group companies</p>
            {loading && <p className="text-sm text-gray-500 mt-1">Loading…</p>}
            {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() =>
                exportToCsv('consolidated-statements', [
                  ...(entities as unknown as Record<string, unknown>[]),
                  {
                    name: 'Consolidated Total',
                    revenue: consolidated.revenue,
                    expenses: consolidated.expenses,
                    assets: consolidated.assets,
                    liabilities: consolidated.liabilities,
                    equity: consolidated.equity,
                    netIncome: consolidated.netIncome,
                  },
                ])
              }
              disabled={entities.length === 0}
            >
              <Download />
              Export Report
            </Button>
            <Button
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Running…' : 'Run Consolidation'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          {[
            { label: 'Consolidated Revenue', value: consolidated.revenue, icon: Banknote, color: 'blue' },
            { label: 'Consolidated Assets', value: consolidated.assets, icon: Building2, color: 'green' },
            { label: 'Net Income', value: consolidated.netIncome, icon: TrendingUp, color: 'purple' },
            { label: 'Total Equity', value: consolidated.equity, icon: PieChart, color: 'orange' }
          ].map((stat, idx) => (
            <div key={idx} className={`bg-gradient-to-br from-${stat.color}-50 to-${stat.color}-100 rounded-lg p-5 border border-${stat.color}-200 shadow-sm`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm font-medium text-${stat.color}-600`}>{stat.label}</p>
                  <p className={`text-2xl font-bold text-${stat.color}-900 mt-1`}>{formatCurrency(stat.value)}</p>
                </div>
                <stat.icon className={`h-10 w-10 text-${stat.color}-600`} />
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Consolidated Income Statement</h2>
          </div>
          <div className="p-3">
            <DataGrid>
              <thead>
                <tr>
                  <th>Entity</th>
                  <th className="text-right">Revenue</th>
                  <th className="text-right">Expenses</th>
                  <th className="text-right">Net Income</th>
                </tr>
              </thead>
              <tbody>
                {entities.map((entity, idx) => (
                  <tr key={idx}>
                    <td className="font-medium text-gray-900">{entity.name}</td>
                    <td className="text-right font-medium text-gray-900">{formatCurrency(entity.revenue)}</td>
                    <td className="text-right font-medium text-orange-600">{formatCurrency(entity.expenses)}</td>
                    <td className="text-right font-medium text-green-600">{formatCurrency(entity.netIncome)}</td>
                  </tr>
                ))}
                <tr className="bg-yellow-50 font-semibold">
                  <td>Eliminations</td>
                  <td className="text-right text-red-600">({formatCurrency(eliminations.revenue)})</td>
                  <td className="text-right text-green-600">({formatCurrency(eliminations.expenses)})</td>
                  <td className="text-right text-red-600">({formatCurrency(eliminations.revenue - eliminations.expenses)})</td>
                </tr>
                <tr className="bg-violet-100 font-semibold border-t-2 border-violet-300">
                  <td className="text-gray-900">Consolidated Total</td>
                  <td className="text-right text-gray-900">{formatCurrency(consolidated.revenue)}</td>
                  <td className="text-right text-gray-900">{formatCurrency(consolidated.expenses)}</td>
                  <td className="text-right text-gray-900">{formatCurrency(consolidated.netIncome)}</td>
                </tr>
              </tbody>
            </DataGrid>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Consolidated Balance Sheet</h2>
          </div>
          <div className="p-3">
            <DataGrid>
              <thead>
                <tr>
                  <th>Entity</th>
                  <th className="text-right">Assets</th>
                  <th className="text-right">Liabilities</th>
                  <th className="text-right">Equity</th>
                </tr>
              </thead>
              <tbody>
                {entities.map((entity, idx) => (
                  <tr key={idx}>
                    <td className="font-medium text-gray-900">{entity.name}</td>
                    <td className="text-right font-medium text-blue-600">{formatCurrency(entity.assets)}</td>
                    <td className="text-right font-medium text-orange-600">{formatCurrency(entity.liabilities)}</td>
                    <td className="text-right font-medium text-green-600">{formatCurrency(entity.equity)}</td>
                  </tr>
                ))}
                <tr className="bg-yellow-50 font-semibold">
                  <td>Eliminations</td>
                  <td className="text-right text-red-600">({formatCurrency(eliminations.assets)})</td>
                  <td className="text-right text-green-600">({formatCurrency(eliminations.liabilities)})</td>
                  <td className="text-right">-</td>
                </tr>
                <tr className="bg-violet-100 font-semibold border-t-2 border-violet-300">
                  <td className="text-gray-900">Consolidated Total</td>
                  <td className="text-right text-gray-900">{formatCurrency(consolidated.assets)}</td>
                  <td className="text-right text-gray-900">{formatCurrency(consolidated.liabilities)}</td>
                  <td className="text-right text-gray-900">{formatCurrency(consolidated.equity)}</td>
                </tr>
              </tbody>
            </DataGrid>
          </div>
        </div>
      </div>
    </div>
  )
}
