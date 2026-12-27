'use client'

import { dateText } from '@/lib/date-text';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { estimationTemplateService, type EstimateTemplate as EstimateTemplateRecord } from '@/services/estimation-template.service'
import EstimateTemplateDialog, { type TemplateDialogMode } from '@/components/estimation/EstimateTemplateDialog'
import {
  FileText,
  Edit2,
  Copy,
  Trash2,
  Eye,
  ArrowLeft,
  Filter,
  Download,
  Plus,
  Star,
} from 'lucide-react'
import { neutralizeCsvFormulas } from '@/lib/csv';

interface EstimateTemplate {
  id: string
  templateCode: string
  templateName: string
  category: string
  description: string
  sections: number
  lineItems: number
  defaultMarkup: number
  usageCount: number
  lastUsed: string
  createdBy: string
  createdDate: string
  isDefault: boolean
  status: 'active' | 'draft' | 'archived'
}

export default function EstimationSettingsTemplatesPage() {
  const router = useRouter()
  const [templates, setTemplates] = useState<EstimateTemplate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeOnly, setActiveOnly] = useState(false)
  const [records, setRecords] = useState<EstimateTemplateRecord[]>([])
  const [dialog, setDialog] = useState<{ mode: TemplateDialogMode; id?: string } | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // Backend returns raw EstimateTemplate[]; map to the page's view model.
        const raw = await estimationTemplateService.findAllTemplates()
        const mapped: EstimateTemplate[] = (raw as any[]).map((t) => {
          const sectionCount = Array.isArray(t.sections) ? (t.sections ?? []).length : 0
          const lineItems = Array.isArray(t.sections)
            ? (t.sections ?? []).reduce(
                (sum: number, s: any) => sum + (Array.isArray(s?.items) ? (s.items ?? []).length : 0),
                0,
              )
            : 0
          const defaultMarkup = Array.isArray(t.defaultMarkups) && (t.defaultMarkups ?? []).length > 0
            ? Number(t.defaultMarkups[0].markupPercentage ?? 0)
            : 0
          return {
            id: t.id,
            templateCode: t.id ? String(t.id).slice(0, 8).toUpperCase() : '',
            templateName: t.name ?? '',
            category: t.category ?? '',
            description: t.description ?? '',
            sections: sectionCount,
            lineItems,
            defaultMarkup,
            usageCount: Number(t.usageCount ?? 0),
            lastUsed: t.lastUsedAt ?? '',
            createdBy: t.createdBy ?? '',
            createdDate: t.createdAt ?? '',
            isDefault: t.isDefault === true,
            status: t.isActive === false ? 'archived' : 'active',
          }
        })
        if (!cancelled) {
          setTemplates(mapped)
          setRecords(raw)
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load templates')
          setTemplates([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [reload])

  const handleExport = () => {
    const headers = ['Code', 'Name', 'Category', 'Sections', 'Line Items', 'Default Markup', 'Usage Count', 'Status']
    const rows = templates.map((t) => [
      t.templateCode,
      t.templateName,
      t.category,
      t.sections,
      t.lineItems,
      t.defaultMarkup,
      t.usageCount,
      t.status,
    ])
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'estimate-templates.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this template?')) return
    try {
      await estimationTemplateService.deleteTemplate(id)
      setTemplates((prev) => prev.filter((t) => t.id !== id))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete template')
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'draft':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'archived':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const totalTemplates = templates.length
  const activeTemplates = templates.filter(t => t.status === 'active').length
  const defaultTemplates = templates.filter(t => t.isDefault).length
  const totalUsage = templates.reduce((sum, t) => sum + (Number(t.usageCount) || 0), 0)

  const visibleTemplates = activeOnly
    ? templates.filter(t => t.status === 'active')
    : templates

  return (
    <div className="p-3">
      {/* Header */}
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
            <h1 className="text-xl font-semibold text-gray-900">Estimate Templates</h1>
            <p className="text-sm text-gray-600 mt-1">Pre-configured templates for quick estimates</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveOnly((prev) => !prev)}
            className={`px-4 py-2 border rounded-lg flex items-center gap-2 ${activeOnly ? 'text-blue-700 bg-blue-50 border-blue-300' : 'text-gray-700 bg-white border-gray-300 hover:bg-gray-50'}`}
          >
            <Filter className="h-4 w-4" />
            {activeOnly ? 'Active Only' : 'Filter'}
          </button>
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
          <Button
            onClick={() => setDialog({ mode: 'new' })}
          >
            <Plus />
            New Template
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading templates…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && templates.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No templates found.
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Templates</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalTemplates}</p>
              <p className="text-xs text-gray-600 mt-1">All templates</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{activeTemplates}</p>
              <p className="text-xs text-gray-600 mt-1">Ready to use</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Default Templates</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{defaultTemplates}</p>
              <p className="text-xs text-gray-600 mt-1">Category defaults</p>
            </div>
            <Star className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Usage</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalUsage}</p>
              <p className="text-xs text-gray-600 mt-1">Times used</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {visibleTemplates.map((template) => (
          <div key={template.id} className="bg-white rounded-lg border border-gray-200">
            <div className="p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-medium">
                      {template.templateCode}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(template.status)}`}>
                      {(template.status ?? '').toUpperCase()}
                    </span>
                    {template.isDefault && (
                      <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                    )}
                  </div>
                  <h3 className="font-semibold text-gray-900 text-sm">{template.templateName}</h3>
                  <p className="text-sm text-gray-600 mt-1">{template.category}</p>
                </div>
              </div>

              <p className="text-sm text-gray-700 mb-2">{template.description}</p>

              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="p-3 bg-blue-50 rounded-lg">
                  <p className="text-xs text-blue-600 mb-1">Sections</p>
                  <p className="text-base font-semibold text-blue-900">{template.sections}</p>
                </div>
                <div className="p-3 bg-green-50 rounded-lg">
                  <p className="text-xs text-green-600 mb-1">Line Items</p>
                  <p className="text-base font-semibold text-green-900">{template.lineItems}</p>
                </div>
                <div className="p-3 bg-purple-50 rounded-lg">
                  <p className="text-xs text-purple-600 mb-1">Default Markup</p>
                  <p className="text-base font-semibold text-purple-900">{template.defaultMarkup}%</p>
                </div>
                <div className="p-3 bg-orange-50 rounded-lg">
                  <p className="text-xs text-orange-600 mb-1">Usage Count</p>
                  <p className="text-base font-semibold text-orange-900">{template.usageCount}</p>
                </div>
              </div>

              <div className="text-xs text-gray-600 mb-2 space-y-1">
                <p>Created by {template.createdBy} on {dateText(template.createdDate)}</p>
                <p>Last used: {dateText(template.lastUsed)}</p>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setDialog({ mode: 'view', id: template.id })}
                  className="flex-1"
                >
                  <Eye />
                  View
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setDialog({ mode: 'edit', id: template.id })}
                >
                  <Edit2 />
                  <span className="text-gray-700">Edit</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setDialog({ mode: 'copy', id: template.id })}
                >
                  <Copy />
                  <span className="text-gray-700">Copy</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleDelete(template.id)}
                >
                  <Trash2 />
                  <span className="text-red-600">Delete</span>
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {dialog && (
        <EstimateTemplateDialog
          mode={dialog.mode}
          template={records.find((r) => r.id === dialog.id)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            setReload((n) => n + 1)
          }}
        />
      )}
    </div>
  )
}
