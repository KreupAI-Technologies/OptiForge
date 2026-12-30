'use client'

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { ArrowLeft, Plus, FileText, Copy, Edit, Trash2, Download, Eye, CheckCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { exportToCsv } from '@/lib/export'
import { estimationTemplateService } from '@/services/estimation-template.service'
import { compactMoney, sharedCurrency } from '@/lib/currency';

interface BOQTemplate {
  id: string
  name: string
  templateCode: string
  category: string
  projectType: string
  description: string
  totalItems: number
  estimatedValue: number
  lastUsed: string
  createdDate: string
  createdBy: string
  status: 'active' | 'draft' | 'archived'
  usageCount: number
  items: BOQItem[]; currency?: string;
}

interface BOQItem {
  itemNo: string
  description: string
  unit: string
  quantity: number
  rate: number
  amount: number; currency?: string;
}

export default function BOQTemplatesPage() {
  const router = useRouter()
  const [selectedCategory, setSelectedCategory] = useState('all')

  const handleCreateTemplate = () => {
    router.push('/estimation/boq/templates/create')
  }

  const handleViewTemplate = (templateId: string) => {
    router.push(`/estimation/boq/templates/view/${templateId}`)
  }

  const handleEditTemplate = (templateId: string) => {
    router.push(`/estimation/boq/templates/edit/${templateId}`)
  }

  const handleUseTemplate = (templateId: string) => {
    router.push(`/estimation/boq/add?template=${templateId}`)
  }

  const handleExportTemplate = (template: BOQTemplate) => {
    exportToCsv(`boq-template-${template.templateCode}`, Array.isArray(template.items) ? template.items : [])
  }

  const [templates, setTemplates] = useState<BOQTemplate[]>([])

  const mapTemplate = (t: any): BOQTemplate => {
    // A template keeps its lines inside sections, each with a default quantity and rate.
    const lines: any[] = Array.isArray(t?.sections) ? t.sections.flatMap((x: any) => x?.items ?? []) : []
    const items: BOQItem[] = lines.map((it: any) => ({
          itemNo: String(it?.itemNumber ?? ''),
          description: it?.description ?? '',
          unit: it?.unit ?? '',
          quantity: Number(it?.defaultQuantity ?? 0),
          rate: Number(it?.defaultRate ?? 0),
          amount: Number(it?.defaultQuantity ?? 0) * Number(it?.defaultRate ?? 0), currency: t?.currency,
        }))
    return {
      id: t?.id ?? '',
      name: t?.name ?? '',
      templateCode: t?.templateCode ?? t?.code ?? t?.id ?? '',
      category: t?.category ?? t?.templateType ?? 'Other',
      projectType: t?.projectType ?? '',
      description: t?.description ?? '',
      totalItems: t?.totalItems != null ? Number(t.totalItems) : items.length,
      estimatedValue: items.reduce((sum, i) => sum + i.amount, 0),
      lastUsed: t?.lastUsedAt ?? t?.lastUsed ?? '',
      createdDate: t?.createdAt ?? t?.createdDate ?? '',
      createdBy: t?.createdBy ?? '',
      status: (t?.isActive === false ? 'archived' : (t?.status ?? 'active')) as BOQTemplate['status'],
      usageCount: Number(t?.usageCount ?? 0),
      items, currency: t?.currency,
    }
  }

  const loadTemplates = async () => {
    try {
      const res = await estimationTemplateService.findAllBoqTemplates()
      setTemplates((Array.isArray(res) ? res : []).map(mapTemplate))
    } catch (error) {
      console.error('Error loading BOQ templates:', error)
      setTemplates([])
    }
  }

  useEffect(() => {
    loadTemplates()
  }, [])

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return
    try {
      await estimationTemplateService.deleteBoqTemplate(templateId)
      await loadTemplates()
    } catch (error) {
      console.error('Error deleting template:', error)
      alert('Failed to delete template. Please try again.')
    }
  }

  const categories = ['all', 'Modular Kitchen', 'Commercial Kitchen', 'Renovation', 'Builder Package', 'Institutional Kitchen']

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

  const filteredTemplates = templates.filter(template =>
    selectedCategory === 'all' || template.category === selectedCategory
  )

  const stats = {
    totalTemplates: templates.filter(t => t.status === 'active').length,
    avgValue: templates.reduce((sum, t) => sum + (Number(t.estimatedValue) || 0), 0) / (templates.length || 1),
    totalUsage: templates.reduce((sum, t) => sum + (Number(t.usageCount) || 0), 0),
    avgItems: templates.reduce((sum, t) => sum + (Number(t.totalItems) || 0), 0) / (templates.length || 1)
  }

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">BOQ Templates</h1>
            <p className="text-sm text-gray-600 mt-1">Pre-configured Bill of Quantities templates for kitchen projects</p>
          </div>
        </div>
        <Button
          onClick={handleCreateTemplate}
        >
          <Plus />
          Create Template
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Templates</p>
              <p className="text-xl font-semibold mt-1">{stats.totalTemplates}</p>
              <p className="text-xs text-gray-600 mt-1">Ready to use</p>
            </div>
            <FileText className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Value</p>
              <p className="text-xl font-semibold mt-1">{compactMoney(Number(stats.avgValue) || 0, sharedCurrency(templates))}</p>
              <p className="text-xs text-gray-600 mt-1">Per template</p>
            </div>
            <FileText className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Usage</p>
              <p className="text-xl font-semibold mt-1">{stats.totalUsage}</p>
              <p className="text-xs text-gray-600 mt-1">Times used</p>
            </div>
            <CheckCircle className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Items</p>
              <p className="text-xl font-semibold mt-1">{Math.round(stats.avgItems)}</p>
              <p className="text-xs text-gray-600 mt-1">Per template</p>
            </div>
            <FileText className="h-5 w-5 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex flex-wrap gap-2">
          {categories.map(category => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${selectedCategory === category
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              {category === 'all' ? 'All Categories' : category}
            </button>
          ))}
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredTemplates.map((template) => (
          <div key={template.id} className="bg-white rounded-lg border border-gray-200">
            <div className="p-3">
              {/* Header */}
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText className="h-4 w-4 text-blue-600" />
                    <h3 className="font-semibold text-gray-900">{template.name}</h3>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(template.status)}`}>
                  {(template.status ?? '').toUpperCase()}
                </span>
              </div>

              {/* Category & Project Type */}
              <div className="flex gap-2 mb-2">
                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                  {template.category}
                </span>
                <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded text-xs font-medium">
                  {template.projectType}
                </span>
              </div>

              {/* Description */}
              <div className="mb-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <p className="text-sm text-gray-700">{template.description}</p>
              </div>

              {/* Key Metrics */}
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                  <p className="text-xs text-green-700 mb-1">Estimated Value</p>
                  <p className="font-semibold text-green-900">{compactMoney(Number(template.estimatedValue) || 0, template.currency)}</p>
                </div>
                <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                  <p className="text-xs text-blue-700 mb-1">Total Items</p>
                  <p className="font-semibold text-blue-900">{template.totalItems} items</p>
                </div>
              </div>

              {/* Sample Items Preview */}
              <div className="mb-2 p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                <p className="text-xs text-indigo-700 mb-2 font-medium">Sample Items (Top 5):</p>
                <div className="space-y-1">
                  {(template.items ?? []).map((item, index) => (
                    <div key={index} className="text-xs text-indigo-900 flex justify-between">
                      <span className="truncate flex-1">{item.itemNo}. {item.description}</span>
                      <span className="font-semibold ml-2">{compactMoney(Number(item.amount) || 0, item.currency)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Metadata */}
              <div className="grid grid-cols-2 gap-2 mb-2 text-sm">
                <div>
                  <p className="text-gray-600">Created By</p>
                  <p className="font-medium text-gray-900">{template.createdBy}</p>
                </div>
                <div>
                  <p className="text-gray-600">Last Used</p>
                  <p className="font-medium text-gray-900">{dateText(template.lastUsed, 'en-IN')}</p>
                </div>
              </div>

              {/* Usage Count */}
              <div className="mb-2 p-3 bg-orange-50 rounded-lg border border-orange-200">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-orange-700 font-medium">Usage Count</p>
                  <p className="font-semibold text-orange-900">{template.usageCount} projects</p>
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => handleViewTemplate(template.id)}
                >
                  <Eye />
                  View
                </Button>
                <Button
                  onClick={() => handleUseTemplate(template.id)}
                >
                  <Copy />
                  Use Template
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleEditTemplate(template.id)}
                >
                  <Edit />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleExportTemplate(template)}
                >
                  <Download />
                  Export
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleDeleteTemplate(template.id)}
                  className="text-red-700 col-span-2"
                >
                  <Trash2 />
                  Delete
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <div className="text-center py-6">
          <FileText className="h-5 w-5 text-gray-400 mb-2" />
          <p className="text-gray-600">No templates found for selected category</p>
        </div>
      )}
    </div>
  )
}
