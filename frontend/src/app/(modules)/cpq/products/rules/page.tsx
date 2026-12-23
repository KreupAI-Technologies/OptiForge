'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  GitBranch,
  Search,
  Filter,
  Download,
  Plus,
  Edit,
  ToggleLeft,
  ToggleRight,
  AlertCircle,
  CheckCircle,
  Loader2
} from 'lucide-react'
import { cpqConfigRuleService } from '@/services/cpq/cpq-orphans.service'
import {
  RuleModal,
  ViewRuleModal,
  FilterModal
} from '@/components/cpq/RuleModals'
import { neutralizeCsvFormulas } from '@/lib/csv';

interface ConfigurationRule {
  id: string
  name: string
  type: 'compatibility' | 'dependency' | 'constraint' | 'pricing'
  condition: string
  action: string
  priority: number
  status: 'active' | 'inactive'
  affectedProducts: number
}

export default function CPQProductsRulesPage() {
  const router = useRouter()

  const [rules, setRules] = useState<ConfigurationRule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    cpqConfigRuleService
      .findAll()
      .then((rows) => {
        if (!active) return
        const mapped: ConfigurationRule[] = (Array.isArray(rows) ? rows : []).map((r) => ({
          id: r.id,
          name: r.name ?? '',
          type: (r.type ?? 'compatibility') as ConfigurationRule['type'],
          condition: r.condition ?? '',
          action: r.action ?? '',
          priority: Number(r.priority) || 1,
          status: (r.status ?? 'active') as ConfigurationRule['status'],
          affectedProducts: Number(r.affectedProducts) || 0
        }))
        setRules(mapped)
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load configuration rules')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Modal states
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false)
  const [selectedRule, setSelectedRule] = useState<ConfigurationRule | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string | null>(null)
  const [appliedFilters, setAppliedFilters] = useState<any>(null)

  // Handlers
  const handleAddRule = () => {
    setSelectedRule(null)
    setIsRuleModalOpen(true)
  }

  const handleEditRule = (rule: ConfigurationRule) => {
    setSelectedRule(rule)
    setIsRuleModalOpen(true)
  }

  const handleViewRule = (rule: ConfigurationRule) => {
    setSelectedRule(rule)
    setIsViewModalOpen(true)
  }

  const [actionError, setActionError] = useState<string | null>(null)

  const ruleBody = (r: Partial<ConfigurationRule>) => ({
    name: r.name,
    type: r.type,
    condition: r.condition || null,
    action: r.action || null,
    priority: Number(r.priority) || 1,
    status: r.status,
    affectedProducts: Number(r.affectedProducts) || 0,
  })

  const fromServer = (r: any): ConfigurationRule => ({
    id: r.id,
    name: r.name ?? '',
    type: (r.type ?? 'compatibility') as ConfigurationRule['type'],
    condition: r.condition ?? '',
    action: r.action ?? '',
    priority: Number(r.priority) || 1,
    status: (r.status ?? 'active') as ConfigurationRule['status'],
    affectedProducts: Number(r.affectedProducts) || 0,
  })

  const handleSaveRule = async (ruleData: Partial<ConfigurationRule>) => {
    setActionError(null)
    try {
      if (selectedRule) {
        const saved = await cpqConfigRuleService.update(selectedRule.id, ruleBody({ ...selectedRule, ...ruleData }) as any)
        setRules((rows) => rows.map((r) => (r.id === selectedRule.id ? fromServer(saved) : r)))
      } else {
        const saved = await cpqConfigRuleService.create(ruleBody(ruleData) as any)
        setRules((rows) => [...rows, fromServer(saved)])
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save the rule')
    }
  }

  const handleToggleStatus = async (rule: ConfigurationRule) => {
    setActionError(null)
    try {
      const saved = await cpqConfigRuleService.update(rule.id, { status: rule.status === 'active' ? 'inactive' : 'active' })
      setRules((rows) => rows.map((r) => (r.id === rule.id ? fromServer(saved) : r)))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not change the rule status')
    }
  }

  const handleExport = () => {
    if (filteredRules.length === 0) return
    const data = filteredRules.map(r => ({
      ID: r.id,
      Name: r.name,
      Type: r.type,
      Condition: r.condition,
      Action: r.action,
      Priority: r.priority,
      'Affected Products': r.affectedProducts,
      Status: r.status
    }))

    const csv = [
      Object.keys(data[0]).join(','),
      ...data.map(row => Object.values(row).map(v =>
        typeof v === 'string' && v.includes(',') ? `"${v}"` : v
      ).join(','))
    ].join('\n')

    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `configuration-rules-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const handleApplyFilters = (filters: any) => {
    setAppliedFilters(filters)
  }

  const handleTypeFilter = (type: string | null) => {
    setSelectedTypeFilter(type)
  }

  // Filtering logic
  const filteredRules = rules.filter(rule => {
    // Search filter
    const matchesSearch = searchQuery === '' ||
      (rule.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (rule.condition ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (rule.action ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (rule.id ?? '').toLowerCase().includes(searchQuery.toLowerCase())

    // Type filter (quick filter buttons)
    const matchesTypeFilter = !selectedTypeFilter || rule.type === selectedTypeFilter

    // Advanced filters
    let matchesFilters = true
    if (appliedFilters) {
      // Types filter
      if ((appliedFilters.types ?? []).length > 0 && !appliedFilters.types.includes(rule.type)) {
        matchesFilters = false
      }

      // Priorities filter
      if ((appliedFilters.priorities ?? []).length > 0 && !appliedFilters.priorities.includes(rule.priority)) {
        matchesFilters = false
      }

      // Status filter
      if ((appliedFilters.status ?? []).length > 0 && !appliedFilters.status.includes(rule.status)) {
        matchesFilters = false
      }

      // Affected products filter
      if (appliedFilters.minAffectedProducts && rule.affectedProducts < parseInt(appliedFilters.minAffectedProducts)) {
        matchesFilters = false
      }
      if (appliedFilters.maxAffectedProducts && rule.affectedProducts > parseInt(appliedFilters.maxAffectedProducts)) {
        matchesFilters = false
      }
    }

    return matchesSearch && matchesTypeFilter && matchesFilters
  })

  const getTypeColor = (type: string) => {
    const colors: any = {
      compatibility: 'bg-blue-100 text-blue-700 border-blue-200',
      dependency: 'bg-purple-100 text-purple-700 border-purple-200',
      constraint: 'bg-orange-100 text-orange-700 border-orange-200',
      pricing: 'bg-green-100 text-green-700 border-green-200'
    }
    return colors[type] || colors.compatibility
  }

  const getStatusColor = (status: string) => {
    return status === 'active'
      ? 'bg-green-100 text-green-700 border-green-200'
      : 'bg-gray-100 text-gray-700 border-gray-200'
  }

  const getPriorityColor = (priority: number) => {
    if (priority === 1) return 'bg-red-100 text-red-700 border-red-200'
    if (priority === 2) return 'bg-yellow-100 text-yellow-700 border-yellow-200'
    return 'bg-gray-100 text-gray-700 border-gray-200'
  }

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => setIsFilterModalOpen(true)}>
            <Filter />
            Filter
          </Button>
          <Button variant="outline" onClick={handleExport}>
            <Download />
            Export
          </Button>
          <Button onClick={handleAddRule}>
            <Plus />
            Add Rule
          </Button>
        </div>
      </div>

      {loading && (
        <div className="mb-2 flex items-center gap-2 text-sm text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading configuration rules...
        </div>
      )}
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {error && !loading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Rules</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{filteredRules.length}</p>
              <p className="text-xs text-gray-600 mt-1">Configuration rules</p>
            </div>
            <GitBranch className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Rules</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {rules.filter(r => r.status === 'active').length}
              </p>
              <p className="text-xs text-gray-600 mt-1">Currently enforced</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">High Priority</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {rules.filter(r => r.priority === 1).length}
              </p>
              <p className="text-xs text-gray-600 mt-1">Critical rules</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Products</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {rules.length > 0 ? Math.round(rules.reduce((sum, r) => sum + (Number(r.affectedProducts) || 0), 0) / (rules.length || 1)) : 0}
              </p>
              <p className="text-xs text-gray-600 mt-1">Per rule</p>
            </div>
            <GitBranch className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Rule Type Filter */}
      <div className="mb-2 flex gap-3">
        <button onClick={() => handleTypeFilter(null)} className={`px-4 py-2 rounded-lg text-sm font-medium ${!selectedTypeFilter ? 'bg-blue-100 text-blue-700 border border-blue-200 hover:bg-blue-200' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}>
          All Rules ({rules.length})
        </button>
        <button onClick={() => handleTypeFilter('compatibility')} className={`px-4 py-2 rounded-lg text-sm ${selectedTypeFilter === 'compatibility' ? 'bg-blue-100 text-blue-700 border border-blue-200' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}>
          Compatibility ({rules.filter(r => r.type === 'compatibility').length})
        </button>
        <button onClick={() => handleTypeFilter('dependency')} className={`px-4 py-2 rounded-lg text-sm ${selectedTypeFilter === 'dependency' ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}>
          Dependency ({rules.filter(r => r.type === 'dependency').length})
        </button>
        <button onClick={() => handleTypeFilter('constraint')} className={`px-4 py-2 rounded-lg text-sm ${selectedTypeFilter === 'constraint' ? 'bg-orange-100 text-orange-700 border border-orange-200' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}>
          Constraint ({rules.filter(r => r.type === 'constraint').length})
        </button>
        <button onClick={() => handleTypeFilter('pricing')} className={`px-4 py-2 rounded-lg text-sm ${selectedTypeFilter === 'pricing' ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'}`}>
          Pricing ({rules.filter(r => r.type === 'pricing').length})
        </button>
      </div>

      {/* Search Bar */}
      <div className="mb-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search configuration rules..."
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
      </div>

      {/* Rules Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Rule Name</th>
                <th className="text-center">Type</th>
                <th>Condition</th>
                <th>Action</th>
                <th className="text-center">Priority</th>
                <th className="text-center">Affected</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRules.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center">
                    <GitBranch className="h-5 w-5 text-gray-400 mb-3" />
                    <p className="text-gray-600 text-base">No rules found</p>
                    <p className="text-gray-500 mt-2">
                      {searchQuery || appliedFilters ? 'Try adjusting your search or filters' : 'Create your first configuration rule to get started'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRules.map((rule) => (
                  <tr key={rule.id} onClick={() => handleViewRule(rule)} className="cursor-pointer">
                    <td>
                      <div className="font-medium text-gray-900">{rule.name}</div>
                      <div className="text-xs text-gray-500">{rule.id}</div>
                    </td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getTypeColor(rule.type)}`}>
                        {rule.type}
                      </span>
                    </td>
                    <td>
                      <div className="text-xs text-gray-700 max-w-xs">{rule.condition}</div>
                    </td>
                    <td>
                      <div className="text-xs text-gray-700 max-w-xs">{rule.action}</div>
                    </td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getPriorityColor(rule.priority)}`}>
                        P{rule.priority}
                      </span>
                    </td>
                    <td className="text-center">
                      <span className="text-gray-700">{rule.affectedProducts} products</span>
                    </td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getStatusColor(rule.status)}`}>
                        {rule.status}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleEditRule(rule); }} className="h-7 w-7" aria-label="Edit">
                          <Edit />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); handleToggleStatus(rule); }} title={rule.status === 'active' ? 'Deactivate' : 'Activate'}>
                          {rule.status === 'active' ? <ToggleRight className="h-4 w-4 text-green-600" /> : <ToggleLeft className="h-4 w-4 text-gray-400" />}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Rule Examples Info Box */}
      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Rule Types:</h3>
        <ul className="text-xs text-blue-700 space-y-1">
          <li><strong>Compatibility:</strong> Defines which options can or cannot be selected together</li>
          <li><strong>Dependency:</strong> Specifies that selecting one option requires another option</li>
          <li><strong>Constraint:</strong> Sets limits on configuration values (min/max, ranges)</li>
          <li><strong>Pricing:</strong> Applies dynamic pricing based on selections (discounts, upcharges)</li>
        </ul>
      </div>

      {/* Modals */}
      <RuleModal
        isOpen={isRuleModalOpen}
        onClose={() => setIsRuleModalOpen(false)}
        onSave={handleSaveRule}
        rule={selectedRule}
      />

      <ViewRuleModal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        rule={selectedRule}
        onEdit={() => {
          setIsViewModalOpen(false)
          setIsRuleModalOpen(true)
        }}
      />

      <FilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        onApply={handleApplyFilters}
      />
    </div>
  )
}
