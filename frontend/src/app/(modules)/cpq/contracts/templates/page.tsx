'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Search, Download, Plus, Eye, Edit, Copy, Star, TrendingUp, Trash2 } from 'lucide-react'
import {
  cpqContractService, ContractClause, ContractTemplate, ContractType, CONTRACT_TYPES,
} from '@/services/cpq/cpq-contract.service'
import { errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, Shell, ConfirmDialog, inputCls, day } from '@/components/cpq/CpqUi'

type Dialog = null | { kind: 'edit'; template: Partial<ContractTemplate> } | { kind: 'preview' | 'delete'; template: ContractTemplate }

export default function CPQContractsTemplatesPage() {
  const router = useRouter()
  const [templates, setTemplates] = useState<ContractTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [type, setType] = useState<ContractType | '' | 'default'>('')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setTemplates(await cpqContractService.findAllTemplates())
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load contract templates') })
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const term = search.trim().toLowerCase()
  const shown = templates.filter(
    (t) =>
      (!type || (type === 'default' ? t.isDefault : t.contractType === type)) &&
      (!term || [t.name, t.description, t.category].some((v) => v?.toLowerCase().includes(term))),
  )
  const label = (v: ContractType) => CONTRACT_TYPES.find((t) => t.value === v)?.label ?? v

  return (
    <div className="w-full h-full px-4 py-2">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="mb-3 flex justify-end gap-3">
        <button
          onClick={() => exportToCsv('contract-templates', shown.map((t) => ({ name: t.name, type: label(t.contractType), clauses: t.clauses?.length ?? 0, termMonths: t.defaultTermMonths ?? '', usage: t.usageCount, default: t.isDefault, active: t.isActive })))}
          disabled={!shown.length}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export
        </button>
        <button onClick={() => setDialog({ kind: 'edit', template: { contractType: 'standard', isActive: true, defaultTermMonths: 12, clauses: [] } })} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
          <Plus className="h-4 w-4" /> Create Template
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
        <Stat label="Templates" value={templates.length} icon={<FileText className="h-8 w-8 text-blue-600" />} />
        <Stat label="Active" value={templates.filter((t) => t.isActive).length} icon={<Star className="h-8 w-8 text-yellow-500" />} />
        <Stat label="Contracts generated" value={templates.reduce((s, t) => s + Number(t.usageCount || 0), 0)} icon={<TrendingUp className="h-8 w-8 text-purple-600" />} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <Tab active={type === ''} onClick={() => setType('')}>All Templates ({templates.length})</Tab>
        {CONTRACT_TYPES.map((t) => (
          <Tab key={t.value} active={type === t.value} onClick={() => setType(t.value)}>
            {t.label} ({templates.filter((x) => x.contractType === t.value).length})
          </Tab>
        ))}
        <Tab active={type === 'default'} onClick={() => setType('default')}>Defaults ({templates.filter((t) => t.isDefault).length})</Tab>
        <div className="relative ml-auto w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search templates…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>

      {loading && <p className="text-sm text-gray-500">Loading templates…</p>}
      {!loading && !shown.length && <p className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">No contract templates found.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {shown.map((t) => (
          <div key={t.id} className={`bg-white rounded-lg border border-gray-200 p-4 ${t.isActive ? '' : 'opacity-60'}`}>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{t.name}</h3>
                <p className="text-xs text-gray-500">{label(t.contractType)}{t.isDefault ? ' · default' : ''}{t.isActive ? '' : ' · inactive'}</p>
              </div>
              {t.isDefault && <Star className="h-4 w-4 text-yellow-500 fill-yellow-400" />}
            </div>
            {t.description && <p className="mt-2 text-sm text-gray-600 line-clamp-2">{t.description}</p>}
            <p className="mt-2 text-xs text-gray-500">{t.clauses?.length ?? 0} clauses · {t.defaultTermMonths ?? '—'} months · used {t.usageCount}× · updated {day(t.updatedAt)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => router.push(`/cpq/contracts/generate?templateId=${t.id}`)} disabled={!t.isActive} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">
                Use Template
              </button>
              <button onClick={() => setDialog({ kind: 'preview', template: t })} className="p-1.5 rounded-lg border border-gray-300" aria-label="Preview" title="Preview"><Eye className="h-4 w-4" /></button>
              <button onClick={() => setDialog({ kind: 'edit', template: t })} className="p-1.5 rounded-lg border border-gray-300" aria-label="Edit" title="Edit"><Edit className="h-4 w-4" /></button>
              <button
                onClick={() => setDialog({ kind: 'edit', template: { name: `${t.name} (copy)`, description: t.description, contractType: t.contractType, clauses: t.clauses, defaultTermMonths: t.defaultTermMonths, category: t.category, isActive: true } })}
                className="p-1.5 rounded-lg border border-gray-300" aria-label="Duplicate" title="Duplicate"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button onClick={() => setDialog({ kind: 'delete', template: t })} className="p-1.5 rounded-lg border border-red-200 text-red-600" aria-label="Delete" title="Delete"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>

      {dialog?.kind === 'edit' && (
        <TemplateDialog template={dialog.template} onClose={() => setDialog(null)} onSaved={async (m) => { setNotice({ kind: 'ok', text: m }); await load() }} />
      )}
      {dialog?.kind === 'preview' && (
        <Shell title={dialog.template.name} subtitle={label(dialog.template.contractType)} onClose={() => setDialog(null)} busy={false} error={null} submitLabel="Close" onSubmit={() => setDialog(null)} wide>
          {dialog.template.description && <p className="text-sm text-gray-600">{dialog.template.description}</p>}
          {(dialog.template.clauses ?? []).sort((a, b) => a.order - b.order).map((c) => (
            <div key={c.clauseId + c.order}>
              <p className="font-medium">{c.order}. {c.title}{c.isRequired ? ' (required)' : ''}</p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{c.content}</p>
            </div>
          ))}
          {!dialog.template.clauses?.length && <p className="text-sm text-gray-500">No clauses.</p>}
        </Shell>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.template.name}`} message="The template will be deleted. Templates already used by contracts can only be deactivated." confirmLabel="Delete"
          onClose={() => setDialog(null)}
          onConfirm={async () => { await cpqContractService.deleteTemplate(dialog.template.id); setNotice({ kind: 'ok', text: 'Template deleted' }); await load() }} />
      )}
    </div>
  )
}

function TemplateDialog({ template, onClose, onSaved }: { template: Partial<ContractTemplate>; onClose: () => void; onSaved: (m: string) => void }) {
  const [form, setForm] = useState(template)
  const [library, setLibrary] = useState<ContractClause[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    cpqContractService.findAllClauses({ isActive: true }).then(setLibrary).catch((e) => setError(errorText(e)))
  }, [])
  const chosen = new Set((form.clauses ?? []).map((c) => c.clauseId))
  const toggle = (c: ContractClause, on: boolean) =>
    setForm((f) => {
      const list = (f.clauses ?? []).filter((x) => x.clauseId !== c.id)
      const next = on
        ? [...list, { clauseId: c.id, title: c.name, content: c.content, order: list.length + 1, isRequired: c.clauseType === 'legal_required', isEditable: c.clauseType !== 'legal_required' }]
        : list
      return { ...f, clauses: next.map((x, i) => ({ ...x, order: i + 1 })) }
    })
  return (
    <Shell title={template.id ? `Edit ${template.name}` : 'New contract template'} onClose={onClose} busy={busy} error={error} submitLabel="Save" wide
      onSubmit={async () => {
        if (!form.name?.trim()) return setError('Name is required')
        setBusy(true)
        setError(null)
        const body: Partial<ContractTemplate> = {
          name: (form.name ?? '').trim(),
          description: form.description,
          contractType: form.contractType,
          category: form.category,
          defaultTermMonths: Number(form.defaultTermMonths) || 12,
          isActive: form.isActive ?? true,
          isDefault: form.isDefault ?? false,
          clauses: form.clauses ?? [],
        }
        try {
          if (template.id) await cpqContractService.updateTemplate(template.id, body)
          else await cpqContractService.createTemplate(body)
          onClose()
          onSaved(template.id ? 'Template saved' : 'Template created')
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}>
      <label className="block text-sm font-medium text-gray-700">Name<input className={inputCls} value={form.name ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block text-sm font-medium text-gray-700">Description<textarea rows={2} className={inputCls} value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <div className="grid grid-cols-3 gap-3">
        <label className="block text-sm font-medium text-gray-700">Type
          <select className={inputCls} value={form.contractType} onChange={(e) => setForm({ ...form, contractType: e.target.value as ContractType })}>
            {CONTRACT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">Default term (months)<input type="number" min={1} className={inputCls} value={form.defaultTermMonths ?? 12} onChange={(e) => setForm({ ...form, defaultTermMonths: Number(e.target.value) })} /></label>
        <div className="space-y-1 pt-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.isDefault ?? false} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} /> Default for this type</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">Clauses from the library ({chosen.size} selected)</p>
        {!library.length && <p className="text-sm text-gray-500">The clause library is empty; add clauses there first.</p>}
        <div className="max-h-56 overflow-y-auto space-y-1 border rounded-lg p-2">
          {library.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={chosen.has(c.id)} onChange={(e) => toggle(c, e.target.checked)} /> {c.name}
              <span className="text-xs text-gray-500 capitalize">{c.category}</span>
            </label>
          ))}
        </div>
      </div>
    </Shell>
  )
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`px-3 py-1.5 rounded-lg border text-sm ${active ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300 hover:bg-gray-50'}`}>
      {children}
    </button>
  )
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200 flex items-center justify-between">
      <div>
        <p className="text-sm text-gray-600">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
      {icon}
    </div>
  )
}
