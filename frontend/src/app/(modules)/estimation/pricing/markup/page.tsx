'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { estimationPricingService } from '@/services/estimation-pricing.service'
import {
  Percent,
  TrendingUp,
  Target,
  Banknote,
  Search,
  Filter,
  Download,
  Calculator,
  Edit2,
  Save,
  Trash2,
} from 'lucide-react'
import { neutralizeCsvFormulas } from '@/lib/csv';
import { compactMoney } from '@/lib/currency';

const companyId = 'default-company-id'

interface MarkupRule {
  id: string
  ruleCode: string
  ruleName: string
  category: string
  subcategory: string
  costBasis: 'direct-cost' | 'full-cost' | 'variable-cost'
  markupPercent: number
  minimumPrice?: number
  maximumPrice?: number
  applicableRange: string
  priority: number
  status: 'active' | 'inactive'
  products: number
  avgSellingPrice: number
  avgMargin: number; currency?: string;
}

interface CategoryMarkup {
  category: string
  defaultMarkup: number
  minMarkup: number
  maxMarkup: number
  products: number
  avgActualMarkup: number
}

export default function PricingMarkupPage() {
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState<number>(0)
  const [markupRules, setMarkupRules] = useState<MarkupRule[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  const loadRules = async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      // Backend returns raw MarkupRule[]; map to the page's MarkupRule view model.
      const res = await estimationPricingService.findAllMarkupRules(companyId)
      const raw = (Array.isArray(res) ? res : []) as any[]
      const mapped: MarkupRule[] = raw.map((r, i) => ({
        id: r.id,
        ruleCode: r.code ?? `MU-${i + 1}`,
        ruleName: r.name ?? '',
        category: r.applyTo ?? '',
        subcategory: '',
        costBasis: 'full-cost',
        markupPercent: Number(r.markupPercentage ?? 0),
        minimumPrice: r.minAmount != null ? Number(r.minAmount) : undefined,
        maximumPrice: r.maxAmount != null ? Number(r.maxAmount) : undefined,
        applicableRange: r.description ?? '',
        priority: Number(r.priority ?? 0),
        status: r.isActive === false ? 'inactive' : 'active',
        products: 0,
        avgSellingPrice: 0,
        avgMargin: 0, currency: r.currency,
      }))
      setMarkupRules(mapped)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load markup rules')
      setMarkupRules([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadRules()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const startEdit = (rule: MarkupRule) => {
    setEditingId(rule.id)
    setEditValue(rule.markupPercent)
  }

  const saveEdit = async (id: string) => {
    try {
      await estimationPricingService.updateMarkupRule(companyId, id, {
        markupPercentage: editValue,
      } as any)
      setMarkupRules((prev) =>
        prev.map((r) => (r.id === id ? { ...r, markupPercent: editValue } : r)),
      )
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update markup rule')
    } finally {
      setEditingId(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this markup rule?')) return
    try {
      await estimationPricingService.deleteMarkupRule(companyId, id)
      setMarkupRules((prev) => prev.filter((r) => r.id !== id))
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to delete markup rule')
    }
  }

  // Client-side filter over the loaded rows driven by the search box.
  const filteredRules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return markupRules
    return markupRules.filter(
      (r) =>
        (r.ruleName ?? '').toLowerCase().includes(q) ||
        (r.ruleCode ?? '').toLowerCase().includes(q) ||
        (r.category ?? '').toLowerCase().includes(q),
    )
  }, [markupRules, searchTerm])

  const handleExport = () => {
    const headers = ['Rule Code', 'Rule Name', 'Category', 'Markup %', 'Priority', 'Status']
    const rows = filteredRules.map((r) => [
      r.ruleCode,
      r.ruleName,
      r.category,
      Number(r.markupPercent ?? 0).toFixed(1),
      r.priority,
      r.status,
    ])
    const csv = [headers, ...rows]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `markup-rules-${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }


  // Derive category guidelines from the fetched markup rules grouped by
  // category. Each metric is computed from the rules themselves (no fabricated
  // example numbers): default = average markup %, min/max = observed range,
  // products = number of rules in the category, avgActual = average markup %.
  const categoryMarkups: CategoryMarkup[] = useMemo(() => {
    const byCategory = new Map<string, number[]>()
    for (const r of markupRules) {
      const key = r.category?.trim() || 'Uncategorized'
      const list = byCategory.get(key) ?? []
      list.push(r.markupPercent)
      byCategory.set(key, list)
    }
    return Array.from(byCategory.entries())
      .map(([category, percents]) => {
        const avg = percents.reduce((s, p) => s + p, 0) / (percents.length || 1)
        return {
          category,
          defaultMarkup: avg,
          minMarkup: Math.min(...percents),
          maxMarkup: Math.max(...percents),
          products: percents.length,
          avgActualMarkup: avg,
        }
      })
      .sort((a, b) => (a.category ?? '').localeCompare(b.category ?? ''))
  }, [markupRules])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'inactive':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getCostBasisColor = (basis: string) => {
    switch (basis) {
      case 'full-cost':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'direct-cost':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'variable-cost':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const totalProducts = markupRules.reduce((sum, r) => sum + (Number(r.products) || 0), 0)
  const avgMarkup = markupRules.length > 0 ? markupRules.reduce((sum, r) => sum + (Number(r.markupPercent) || 0), 0) / (markupRules.length || 1) : 0
  const activeRules = markupRules.filter(r => r.status === 'active').length

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2 flex items-center justify-end gap-3">
        <Button
          variant="outline"
          onClick={() => router.push('/estimation/pricing/add')}
        >
          <Calculator />
          Calculator
        </Button>
        <Button
          variant="outline"
          onClick={loadRules}
        >
          <Filter />
          Filter
        </Button>
        <Button
          onClick={handleExport}
        >
          <Download />
          Export
        </Button>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading markup rules…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && markupRules.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No markup rules found.
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Rules</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{activeRules}</p>
              <p className="text-xs text-gray-600 mt-1">Total {markupRules.length} rules</p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Markup</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgMarkup.toFixed(1)}%</p>
              <p className="text-xs text-gray-600 mt-1">Across all rules</p>
            </div>
            <Percent className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Products Covered</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalProducts}</p>
              <p className="text-xs text-gray-600 mt-1">Unique products</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Categories</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{categoryMarkups.length}</p>
              <p className="text-xs text-gray-600 mt-1">Product categories</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Category Markup Summary */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Category Markup Guidelines</h2>
        </div>
        <div className="p-3">
          {categoryMarkups.length === 0 && (
            <p className="text-sm text-gray-500">No category guidelines available.</p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {categoryMarkups.map((cat) => (
              <div key={cat.category} className="p-3 rounded-lg border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <p className="font-semibold text-gray-900 text-sm">{cat.category}</p>
                    <p className="text-xs text-gray-600 mt-1">{cat.products} {cat.products === 1 ? 'rule' : 'rules'}</p>
                  </div>
                  <Calculator className="h-4 w-4 text-gray-400" />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Default:</span>
                    <span className="font-semibold text-gray-900">{Number(cat.defaultMarkup ?? 0).toFixed(1)}%</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Range:</span>
                    <span className="font-medium text-gray-900">{cat.minMarkup}% - {cat.maxMarkup}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full"
                      style={{ width: `${cat.maxMarkup > 0 ? Math.min((cat.avgActualMarkup / cat.maxMarkup) * 100, 100) : 0}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Actual Avg:</span>
                    <span className="font-semibold text-green-600">{Number(cat.avgActualMarkup ?? 0).toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Markup Rules Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Markup Rules</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search rules..."
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="of-table">
            <thead>
              <tr>
                <th>Rule</th>
                <th>Category</th>
                <th>Cost Basis</th>
                <th>Markup %</th>
                <th>Price Range</th>
                <th>Products</th>
                <th>Avg Results</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRules.length === 0 && (
                <tr>
                  <td colSpan={9} className="text-center text-gray-500">
                    {isLoading ? 'Loading...' : 'No markup rules found.'}
                  </td>
                </tr>
              )}
              {filteredRules.map((rule) => (
                <tr key={rule.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{rule.ruleName}</p>
                      <p className="text-xs text-gray-600 mt-1">{rule.ruleCode} - {rule.subcategory}</p>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{rule.category}</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getCostBasisColor(rule.costBasis)}`}>
                      {(rule.costBasis ?? '').toUpperCase().replace('-', ' ')}
                    </span>
                  </td>
                  <td>
                    {editingId === rule.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={editValue}
                          onChange={(e) => setEditValue(Number(e.target.value))}
                          className="h-8 w-20 rounded border border-gray-300 px-2 text-sm"
                          step="0.1"
                        />
                        <span className="text-gray-600">%</span>
                      </div>
                    ) : (
                      <p className="font-semibold text-green-600">{Number(rule.markupPercent ?? 0).toFixed(1)}%</p>
                    )}
                  </td>
                  <td>
                    <p className="text-gray-900">
                      {rule.minimumPrice == null && rule.maximumPrice == null
                        ? 'Any price'
                        : `${compactMoney(rule.minimumPrice ?? 0, rule.currency)} ${rule.maximumPrice == null ? 'and above' : `- ${compactMoney(Number(rule.maximumPrice) || 0, rule.currency)}`}`}
                    </p>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{rule.products}</p>
                    <p className="text-xs text-gray-600">products</p>
                  </td>
                  <td>
                    <p className="text-gray-900">{compactMoney(Number(rule.avgSellingPrice) || 0, rule.currency)}</p>
                    <p className="text-xs text-green-600">{Number(rule.avgMargin ?? 0).toFixed(1)}% margin</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(rule.status)}`}>
                      {(rule.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      {editingId === rule.id ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => saveEdit(rule.id)}
                          className="h-7 w-7"
                        >
                          <Save />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => startEdit(rule)}
                          className="h-7 w-7"
                        >
                          <Edit2 />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(rule.id)}
                        className="text-red-700 h-7 w-7"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
