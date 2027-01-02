'use client'

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { X, GitBranch, TrendingUp, TrendingDown, FileText, Copy, Clock } from 'lucide-react'
import { useState } from 'react'
import { companyCurrency } from '@/lib/currency';

const money = (n: number, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)

export interface QuoteVersion {
  id: string
  quoteNumber: string
  version: string
  customerName: string
  value: number
  currency?: string
  changes: string[]
  changeType: 'price-increase' | 'price-decrease' | 'items-added' | 'items-removed' | 'terms-updated'
  createdBy: string
  createdDate: string
  status: 'draft' | 'sent' | 'current' | 'superseded'
}

interface ViewVersionModalProps {
  isOpen: boolean
  onClose: () => void
  version: QuoteVersion | null
  onCompare?: () => void
  onCreateNew?: () => void
}

interface CompareVersionsModalProps {
  isOpen: boolean
  onClose: () => void
  version1: QuoteVersion | null
  version2: QuoteVersion | null
}

interface FilterModalProps {
  isOpen: boolean
  onClose: () => void
  onApply: (filters: any) => void
}

interface VersionTimelineModalProps {
  isOpen: boolean
  onClose: () => void
  quoteNumber: string
  versions: QuoteVersion[]
}

export function ViewVersionModal({ isOpen, onClose, version, onCompare, onCreateNew }: ViewVersionModalProps) {
  if (!isOpen || !version) return null

  const getChangeTypeColor = (type: string) => {
    const colors: any = {
      'price-increase': 'bg-red-100 text-red-700 border-red-200',
      'price-decrease': 'bg-green-100 text-green-700 border-green-200',
      'items-added': 'bg-blue-100 text-blue-700 border-blue-200',
      'items-removed': 'bg-orange-100 text-orange-700 border-orange-200',
      'terms-updated': 'bg-purple-100 text-purple-700 border-purple-200'
    }
    return colors[type] || colors['items-added']
  }

  const getChangeTypeIcon = (type: string) => {
    if (type === 'price-increase') return <TrendingUp className="h-4 w-4" />
    if (type === 'price-decrease') return <TrendingDown className="h-4 w-4" />
    return <FileText className="h-4 w-4" />
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="h-4 w-4" />
            <div>
              <h2 className="text-base font-semibold">{version.quoteNumber} - {version.version}</h2>
              <p className="text-sm opacity-90">{version.customerName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-blue-700 rounded-lg p-1 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          {/* Version Details */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Version ID</label>
              <p className="text-gray-900 font-mono">{version.id}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Status</label>
              <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${
                version.status === 'current' ? 'bg-green-100 text-green-700 border-green-200' :
                version.status === 'sent' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                version.status === 'superseded' ? 'bg-orange-100 text-orange-700 border-orange-200' :
                'bg-gray-100 text-gray-700 border-gray-200'
              }`}>
                {version.status}
              </span>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Created By</label>
              <p className="text-gray-900">{version.createdBy}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Created Date</label>
              <p className="text-gray-900">
                {dateText(version.createdDate, 'en-IN', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric'
                })}
              </p>
            </div>
          </div>

          {/* Quote Value */}
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Quote Value</h3>
            <p className="text-xl font-semibold text-gray-900">
              {money(version.value, version.currency)}
            </p>
            <p className="text-sm text-gray-600 mt-2">
            </p>
          </div>

          {/* Change Type */}
          <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Change Type</h3>
            <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-full border ${getChangeTypeColor(version.changeType)}`}>
              {getChangeTypeIcon(version.changeType)}
              <span className="font-semibold capitalize">{(version.changeType ?? '').replace(/-/g, ' ')}</span>
            </div>
          </div>

          {/* Changes Made */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Changes Made in This Version</h3>
            <ul className="space-y-2">
              {(version.changes ?? []).map((change, idx) => (
                <li key={idx} className="flex items-start gap-3 bg-white rounded-lg p-3 border border-gray-200">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-semibold">
                    {idx + 1}
                  </span>
                  <span className="text-sm text-gray-700">{change}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-3 border-t">
            <Button
              variant="outline"
              onClick={onClose}
            >
              Close
            </Button>
            <div className="flex gap-3">
              {onCompare && (
                <Button
                  onClick={onCompare}
                >
                  <GitBranch />
                  Compare Versions
                </Button>
              )}
              {onCreateNew && version.status === 'current' && (
                <Button
                  onClick={onCreateNew}
                >
                  <Copy />
                  Create New Version
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function CompareVersionsModal({ isOpen, onClose, version1, version2 }: CompareVersionsModalProps) {
  if (!isOpen || !version1 || !version2) return null

  const valueDiff = version2.value - version1.value
  const percentChange = percentText(valueDiff, version1.value, 2)

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="h-4 w-4" />
            <div>
              <h2 className="text-base font-semibold">Compare Versions</h2>
              <p className="text-sm opacity-90">{version1.version} vs {version2.version}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-purple-700 rounded-lg p-1 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          {/* Value Comparison */}
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Value Comparison</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-sm text-gray-600 mb-1">{version1.version}</p>
                <p className="text-xl font-semibold text-gray-900">{money(version1.value, version1.currency)}</p>
              </div>
              <div className="flex flex-col items-center justify-center">
                <div className={`flex items-center gap-2 px-3 py-2 rounded-full ${
                  valueDiff > 0 ? 'bg-gray-100 text-gray-600' : valueDiff < 0 ? 'bg-gray-100 text-gray-600' : 'bg-gray-100 text-gray-700'
                }`}>
                  {valueDiff > 0 ? <TrendingUp className="h-4 w-4 text-gray-400" /> : valueDiff < 0 ? <TrendingDown className="h-4 w-4 text-gray-400" /> : null}
                  <span className="font-semibold">
                    {valueDiff > 0 ? '+' : ''}{percentChange}%
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-2">
                  {valueDiff > 0 ? '+' : ''}{money(Math.abs(valueDiff), version2.currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-600 mb-1">{version2.version}</p>
                <p className="text-xl font-semibold text-gray-900">{money(version2.value, version2.currency)}</p>
              </div>
            </div>
          </div>

          {/* Side-by-Side Comparison */}
          <div className="grid grid-cols-2 gap-2">
            {/* Version 1 */}
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{version1.version}</h3>
              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
                  <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${
                    version1.status === 'current' ? 'bg-green-100 text-green-700 border-green-200' :
                    version1.status === 'superseded' ? 'bg-orange-100 text-orange-700 border-orange-200' :
                    'bg-gray-100 text-gray-700 border-gray-200'
                  }`}>
                    {version1.status}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Change Type</label>
                  <p className="text-sm text-gray-900 capitalize">{(version1.changeType ?? '').replace(/-/g, ' ')}</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Created By</label>
                  <p className="text-sm text-gray-900">{version1.createdBy}</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
                  <p className="text-sm text-gray-900">
                    {dateText(version1.createdDate, 'en-IN')}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-2">Changes</label>
                  <ul className="space-y-1">
                    {(version1.changes ?? []).map((change, idx) => (
                      <li key={idx} className="text-xs text-gray-700 flex items-start gap-1">
                        <span className="text-blue-600 mt-0.5">•</span>
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Version 2 */}
            <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
              <h3 className="text-sm font-semibold text-blue-900 mb-2">{version2.version}</h3>
              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-medium text-blue-700 mb-1">Status</label>
                  <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${
                    version2.status === 'current' ? 'bg-green-100 text-green-700 border-green-200' :
                    version2.status === 'superseded' ? 'bg-orange-100 text-orange-700 border-orange-200' :
                    'bg-gray-100 text-gray-700 border-gray-200'
                  }`}>
                    {version2.status}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-blue-700 mb-1">Change Type</label>
                  <p className="text-sm text-blue-900 capitalize">{(version2.changeType ?? '').replace(/-/g, ' ')}</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-blue-700 mb-1">Created By</label>
                  <p className="text-sm text-blue-900">{version2.createdBy}</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-blue-700 mb-1">Date</label>
                  <p className="text-sm text-blue-900">
                    {dateText(version2.createdDate, 'en-IN')}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-blue-700 mb-2">Changes</label>
                  <ul className="space-y-1">
                    {(version2.changes ?? []).map((change, idx) => (
                      <li key={idx} className="text-xs text-blue-900 flex items-start gap-1">
                        <span className="text-blue-600 mt-0.5">•</span>
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end pt-3 border-t">
            <Button
              variant="outline"
              onClick={onClose}
            >
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function VersionTimelineModal({ isOpen, onClose, quoteNumber, versions }: VersionTimelineModalProps) {
  if (!isOpen) return null

  const sortedVersions = [...versions].sort((a, b) =>
    new Date(b.createdDate).getTime() - new Date(a.createdDate).getTime()
  )

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Clock className="h-4 w-4" />
            <div>
              <h2 className="text-base font-semibold">Version Timeline</h2>
              <p className="text-sm opacity-90">{quoteNumber}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-indigo-700 rounded-lg p-1 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          {/* Timeline */}
          <div className="relative">
            {/* Timeline Line */}
            <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gray-200"></div>

            {/* Timeline Items */}
            <div className="space-y-2">
              {sortedVersions.map((version, index) => (
                <div key={version.id} className="relative pl-20">
                  {/* Timeline Dot */}
                  <div className={`absolute left-0 w-16 h-16 rounded-full flex items-center justify-center ${
                    version.status === 'current' ? 'bg-green-100 border-4 border-green-500' :
                    version.status === 'sent' ? 'bg-blue-100 border-4 border-blue-500' :
                    'bg-gray-100 border-4 border-gray-300'
                  }`}>
                    <span className="text-base font-semibold text-gray-900">{version.version}</span>
                  </div>

                  {/* Content Card */}
                  <div className={`bg-white rounded-lg border-2 p-3 ${
                    version.status === 'current' ? 'border-green-300' : 'border-gray-200'
                  }`}>
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900">{version.version}</h3>
                        <p className="text-xs text-gray-500">
                          {dateText(version.createdDate, 'en-IN', {
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${
                        version.status === 'current' ? 'bg-green-100 text-green-700' :
                        version.status === 'sent' ? 'bg-blue-100 text-blue-700' :
                        version.status === 'superseded' ? 'bg-orange-100 text-orange-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {version.status}
                      </span>
                    </div>

                    <div className="mb-2">
                      <p className="text-sm text-gray-600">Created by: <span className="font-medium text-gray-900">{version.createdBy}</span></p>
                      <p className="text-base font-semibold text-green-700 mt-1">
                        {money(version.value, version.currency)}
                      </p>
                    </div>

                    <div className="mb-2">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-semibold rounded ${
                        version.changeType === 'price-increase' ? 'bg-red-100 text-red-700' :
                        version.changeType === 'price-decrease' ? 'bg-green-100 text-green-700' :
                        version.changeType === 'items-added' ? 'bg-blue-100 text-blue-700' :
                        version.changeType === 'items-removed' ? 'bg-orange-100 text-orange-700' :
                        'bg-purple-100 text-purple-700'
                      }`}>
                        {(version.changeType ?? '').replace(/-/g, ' ')}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-gray-700 mb-1">Changes:</p>
                      <ul className="space-y-1">
                        {(version.changes ?? []).map((change, idx) => (
                          <li key={idx} className="text-xs text-gray-600 flex items-start gap-1">
                            <span className="text-blue-600 mt-0.5">•</span>
                            <span>{change}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end pt-3 mt-3 border-t">
            <Button
              variant="outline"
              onClick={onClose}
            >
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function FilterModal({ isOpen, onClose, onApply }: FilterModalProps) {
  const [filters, setFilters] = useState({
    status: [] as string[],
    changeTypes: [] as string[],
    dateRange: { start: '', end: '' }
  })

  const handleApply = () => {
    onApply(filters)
    onClose()
  }

  const handleReset = () => {
    setFilters({
      status: [],
      changeTypes: [],
      dateRange: { start: '', end: '' }
    })
  }

  const toggleArrayFilter = (key: 'status' | 'changeTypes', value: string) => {
    setFilters(prev => ({
      ...prev,
      [key]: prev[key].includes(value)
        ? prev[key].filter((v: string) => v !== value)
        : [...prev[key], value]
    }))
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        {/* Header */}
        <div className="px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold">Filter Versions</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-blue-700 rounded-lg p-1 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 space-y-3">
          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">Status</label>
            <div className="grid grid-cols-2 gap-2">
              {['current', 'sent', 'superseded', 'draft'].map((status) => (
                <button
                  key={status}
                  onClick={() => toggleArrayFilter('status', status)}
                  className={`px-4 py-2 rounded-lg border transition-colors capitalize ${
                    filters.status.includes(status)
                      ? 'bg-blue-100 text-blue-700 border-blue-300'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Change Types */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">Change Type</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                'price-increase',
                'price-decrease',
                'items-added',
                'items-removed',
                'terms-updated'
              ].map((type) => (
                <button
                  key={type}
                  onClick={() => toggleArrayFilter('changeTypes', type)}
                  className={`px-4 py-2 rounded-lg border transition-colors text-sm ${
                    filters.changeTypes.includes(type)
                      ? 'bg-blue-100 text-blue-700 border-blue-300'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {type.replace(/-/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">Date Range</label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-600 mb-1">Start Date</label>
                <input
                  type="date"
                  value={filters.dateRange.start}
                  onChange={(e) => setFilters({ ...filters, dateRange: { ...filters.dateRange, start: e.target.value } })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">End Date</label>
                <input
                  type="date"
                  value={filters.dateRange.end}
                  onChange={(e) => setFilters({ ...filters, dateRange: { ...filters.dateRange, end: e.target.value } })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-between pt-3 border-t">
            <Button
              variant="outline"
              onClick={handleReset}
            >
              Reset Filters
            </Button>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                onClick={handleApply}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
