'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback } from 'react'
import { Plus, Mail, Target, BarChart, Copy, Edit2, Trash2, AlertCircle, Loader2 } from 'lucide-react'
import { supportAutomation, type ResponseTemplateRecord } from '@/services/support-automation.service'
import { AutomationModal, errorText } from '@/components/support/automation/AutomationWidgets'
import { ListSelect } from '@/components/ui/ListSelect'
import { listStart } from '@/lib/option-lists'

const CATEGORIES = ['Acknowledgment', 'Update', 'Resolution', 'Escalation', 'Survey', 'Follow-up', 'General']
const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm'

interface TemplateForm {
  id: string | null
  name: string
  category: string
  subject: string
  body: string
  keywords: string
  language: string
  active: boolean
}

const EMPTY: TemplateForm = { id: null, name: '', category: listStart('support_responses_category'), subject: '', body: '', keywords: '', language: 'English', active: true }

const getCategoryColor = (category: string | null) => {
  const colors: Record<string, string> = {
    'Acknowledgment': 'bg-blue-100 text-blue-700',
    'Update': 'bg-purple-100 text-purple-700',
    'Resolution': 'bg-green-100 text-green-700',
    'Escalation': 'bg-orange-100 text-orange-700',
    'Survey': 'bg-pink-100 text-pink-700',
    'Follow-up': 'bg-yellow-100 text-yellow-700',
  }
  return colors[category ?? ''] || 'bg-gray-100 text-gray-700'
}

const toForm = (t: ResponseTemplateRecord, copy = false): TemplateForm => ({
  id: copy ? null : t.id,
  name: copy ? `${t.name} (copy)` : t.name,
  category: t.category ?? 'General',
  subject: t.subject ?? '',
  body: t.body ?? '',
  keywords: (t.trigger?.conditions ?? []).join(', '),
  language: t.language || 'English',
  active: copy ? false : t.active,
})

export default function AutoResponses() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [templates, setTemplates] = useState<ResponseTemplateRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [form, setForm] = useState<TemplateForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      setTemplates(await supportAutomation.templates.list())
    } catch (e) {
      setLoadError(errorText(e, 'Could not load templates'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const q = searchQuery.toLowerCase()
  const filtered = templates.filter(t =>
    (selectedCategory === 'All' || (t.category ?? 'General') === selectedCategory) &&
    ((t.name ?? '').toLowerCase().includes(q) || (t.subject ?? '').toLowerCase().includes(q)),
  )

  const save = async () => {
    if (!form) return
    if (!form.name.trim()) { setFormError('Give the template a name.'); return }
    if (!form.body.trim()) { setFormError('Write the reply text.'); return }
    setSaving(true)
    setFormError(null)
    const body = {
      name: (form.name ?? '').trim(),
      category: form.category,
      subject: (form.subject ?? '').trim() || null,
      body: form.body,
      trigger: { type: 'Suggested Reply', conditions: (form.keywords ?? '').split(',').map(k => k.trim()).filter(Boolean) },
      language: (form.language ?? '').trim() || 'English',
      active: form.active,
    }
    try {
      if (form.id) await supportAutomation.templates.update(form.id, body)
      else await supportAutomation.templates.create(body)
      setForm(null)
      await load()
    } catch (e) {
      setFormError(errorText(e, 'Could not save the template'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (t: ResponseTemplateRecord) => {
    if (!window.confirm(`Delete the template "${t.name}"?`)) return
    setBusyId(t.id)
    setActionError(null)
    try {
      await supportAutomation.templates.remove(t.id)
      await load()
    } catch (e) {
      setActionError(errorText(e, 'Could not delete the template'))
    } finally {
      setBusyId(null)
    }
  }

  const rated = templates.filter(t => Number(t.effectivenessRate) > 0)
  const stats = [
    { label: 'Total Templates', value: templates.length, change: `${templates.filter(t => t.active).length} active`, icon: Mail, color: 'bg-blue-500' },
    { label: 'Total Usage', value: templates.reduce((sum, t) => sum + (t.usageCount ?? 0), 0).toLocaleString(), change: 'Replies sent from templates', icon: BarChart, color: 'bg-orange-500' },
    {
      label: 'Avg Effectiveness',
      value: rated.length ? `${(rated.reduce((s, t) => s + Number(t.effectivenessRate), 0) / (rated.length || 1)).toFixed(1)}%` : '—',
      change: 'Share of helpful ratings',
      icon: Target,
      color: 'bg-purple-500',
    },
  ]

  return (
    <div className="p-3 space-y-2">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Response Templates</h1>
          <p className="text-gray-600 mt-1">Replies agents send from tickets; active templates whose keywords match a ticket are suggested first</p>
        </div>
        <Button onClick={() => { setFormError(null); setForm({ ...EMPTY }) }}>
          <Plus />
          Create Template
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading templates…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />{loadError}</span>
          <button onClick={load} className="underline">Retry</button>
        </div>
      )}
      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {stats.map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="bg-white rounded-lg border p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 text-sm">{stat.label}</span>
                <div className="flex-shrink-0 text-gray-400"><Icon className="h-4 w-4" /></div>
              </div>
              <div className="text-xl font-semibold text-gray-900">{stat.value}</div>
              <div className="text-xs text-gray-500 mt-1">{stat.change}</div>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-lg border p-3">
        <div className="flex flex-col md:flex-row gap-2">
          <input
            type="text"
            placeholder="Search templates..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
          />
          <div className="flex gap-2 flex-wrap">
            {['All', ...CATEGORIES].map(category => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  selectedCategory === category ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filtered.map(template => (
          <div key={template.id} className="bg-white rounded-lg border p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <span className={`px-3 py-1 rounded text-xs font-medium ${getCategoryColor(template.category)}`}>{template.category ?? 'General'}</span>
                  <span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-700">{template.language}</span>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${template.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                    {template.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-gray-900 mb-1">{template.name}</h3>
                {template.subject && <div className="text-sm text-gray-600 mb-2"><strong>Subject:</strong> {template.subject}</div>}
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" onClick={() => { setFormError(null); setForm(toForm(template)) }}>
                  <Edit2 /><span className="text-gray-700">Edit</span>
                </Button>
                <Button variant="ghost" onClick={() => { setFormError(null); setForm(toForm(template, true)) }}>
                  <Copy /><span className="text-blue-700">Copy</span>
                </Button>
                <Button variant="ghost" disabled={busyId === template.id} onClick={() => remove(template)}>
                  <Trash2 /><span className="text-red-700">Delete</span>
                </Button>
              </div>
            </div>

            <div className="bg-gray-50 rounded p-3 mb-2 max-h-32 overflow-y-auto">
              <pre className="text-xs text-gray-700 whitespace-pre-wrap font-mono">{template.body ?? ''}</pre>
            </div>

            <div className="mb-2">
              <div className="text-xs font-medium text-gray-700 mb-1">KEYWORDS:</div>
              <div className="flex flex-wrap gap-2">
                {(template.trigger?.conditions ?? []).length === 0 && <span className="text-xs text-gray-500">Matched on name, subject and category</span>}
                {(template.trigger?.conditions ?? []).map((k, idx) => (
                  <span key={idx} className="px-2 py-1 bg-white border border-gray-300 rounded text-xs">{k}</span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-gray-200">
              <div>
                <div className="text-xs text-gray-500">Usage</div>
                <div className="text-base font-semibold text-gray-900">{template.usageCount}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Effectiveness</div>
                <div className="text-base font-semibold text-gray-900">{Number(template.effectivenessRate) > 0 ? `${Number(template.effectivenessRate).toFixed(0)}%` : 'Not rated'}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {!isLoading && filtered.length === 0 && (
        <div className="text-center py-6 bg-gray-50 rounded-lg">
          <Mail className="h-5 w-5 text-gray-400 mx-auto mb-2" />
          <p className="text-gray-600">{templates.length ? 'No templates match your filters' : 'No response templates yet'}</p>
        </div>
      )}

      {form && (
        <AutomationModal
          title={form.id ? 'Edit Template' : 'Create Template'}
          onClose={() => setForm(null)}
          wide
          footer={<>
            <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Template
            </Button>
          </>}
        >
          <div className="space-y-3">
            {formError && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{formError}</div>}
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input className={field} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <ListSelect list="support_responses_category" className={field} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
              <input className={field} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reply text</label>
              <textarea className={`${field} font-mono`} rows={8} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
              <p className="text-xs text-gray-500 mt-1">Placeholders: {'{{customer_name}}'}, {'{{ticket_number}}'}, {'{{subject}}'}</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Keywords (comma separated)</label>
                <input className={field} value={form.keywords} onChange={e => setForm({ ...form, keywords: e.target.value })} placeholder="password, login, reset" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Language</label>
                <input className={field} value={form.language} onChange={e => setForm({ ...form, language: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> Active (offered as a suggested reply)
            </label>
          </div>
        </AutomationModal>
      )}
    </div>
  )
}
