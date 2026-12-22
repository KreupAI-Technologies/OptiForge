'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Search, Download, Plus, Eye, Edit, Copy, Star, ToggleLeft, ToggleRight, Layers, TrendingUp, Trash2, X } from 'lucide-react'
import { cpqProposalService, ProposalTemplate } from '@/services/cpq/cpq-proposal.service'
import { errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, Shell, ConfirmDialog, inputCls, day } from '@/components/cpq/CpqUi'

type Section = NonNullable<ProposalTemplate['sections']>[number]
type Dialog = null | { kind: 'edit'; template: Partial<ProposalTemplate> } | { kind: 'preview' | 'delete'; template: ProposalTemplate }

export default function CPQProposalsTemplatesPage() {
  const router = useRouter()
  const [templates, setTemplates] = useState<ProposalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [category, setCategory] = useState<string>('')
  const [defaultsOnly, setDefaultsOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setTemplates(await cpqProposalService.findAllTemplates())
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load proposal templates') })
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const categories = useMemo(() => [...new Set(templates.map((t) => t.category).filter(Boolean) as string[])].sort(), [templates])
  const term = search.trim().toLowerCase()
  const shown = templates.filter(
    (t) =>
      (!category || t.category === category) &&
      (!defaultsOnly || t.isDefault) &&
      (!term || [t.name, t.description, t.category].some((v) => v?.toLowerCase().includes(term))),
  )

  const toggleActive = async (t: ProposalTemplate) => {
    try {
      await cpqProposalService.updateTemplate(t.id, { isActive: !t.isActive })
      setNotice({ kind: 'ok', text: `${t.name} ${t.isActive ? 'deactivated' : 'activated'}` })
      await load()
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    }
  }

  return (
    <div className="w-full h-full px-4 py-2">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="mb-3 flex justify-end gap-3">
        <button
          onClick={() => exportToCsv('proposal-templates', shown.map((t) => ({ name: t.name, category: t.category ?? '', sections: t.sections?.length ?? 0, usage: t.usageCount, default: t.isDefault, active: t.isActive, updated: t.updatedAt })))}
          disabled={!shown.length}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export
        </button>
        <button onClick={() => setDialog({ kind: 'edit', template: { isActive: true, sections: [] } })} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
          <Plus className="h-4 w-4" /> Create Template
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
        <Stat label="Templates" value={templates.length} icon={<FileText className="h-8 w-8 text-blue-600" />} />
        <Stat label="Active" value={templates.filter((t) => t.isActive).length} icon={<Layers className="h-8 w-8 text-green-600" />} />
        <Stat label="Proposals built" value={templates.reduce((s, t) => s + Number(t.usageCount || 0), 0)} icon={<TrendingUp className="h-8 w-8 text-purple-600" />} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <Tab active={!category && !defaultsOnly} onClick={() => { setCategory(''); setDefaultsOnly(false) }}>All Templates ({templates.length})</Tab>
        {categories.map((c) => (
          <Tab key={c} active={category === c} onClick={() => setCategory(c)}>{c} ({templates.filter((t) => t.category === c).length})</Tab>
        ))}
        <Tab active={defaultsOnly} onClick={() => setDefaultsOnly((v) => !v)}>Default ({templates.filter((t) => t.isDefault).length})</Tab>
        <div className="relative ml-auto w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search templates…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>

      {loading && <p className="text-sm text-gray-500">Loading templates…</p>}
      {!loading && !shown.length && <p className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">No proposal templates found.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {shown.map((t) => (
          <div key={t.id} className={`bg-white rounded-lg border border-gray-200 p-4 ${t.isActive ? '' : 'opacity-60'}`}>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{t.name}</h3>
                <p className="text-xs text-gray-500">{t.category || 'Uncategorised'}{t.isDefault ? ' · default' : ''}</p>
              </div>
              {t.isDefault && <Star className="h-4 w-4 text-yellow-500 fill-yellow-400" />}
            </div>
            {t.description && <p className="mt-2 text-sm text-gray-600 line-clamp-2">{t.description}</p>}
            <p className="mt-2 text-xs text-gray-500">{t.sections?.length ?? 0} sections · used {t.usageCount}× · updated {day(t.updatedAt)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => router.push(`/cpq/proposals/builder?templateId=${t.id}`)} disabled={!t.isActive} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">Use Template</button>
              <button onClick={() => setDialog({ kind: 'preview', template: t })} className="p-1.5 rounded-lg border border-gray-300" aria-label="Preview" title="Preview"><Eye className="h-4 w-4" /></button>
              <button onClick={() => setDialog({ kind: 'edit', template: t })} className="p-1.5 rounded-lg border border-gray-300" aria-label="Edit" title="Edit"><Edit className="h-4 w-4" /></button>
              <button onClick={() => setDialog({ kind: 'edit', template: { name: `${t.name} (copy)`, description: t.description, category: t.category, sections: t.sections, defaultCoverLetter: t.defaultCoverLetter, defaultFooter: t.defaultFooter, isActive: true } })}
                className="p-1.5 rounded-lg border border-gray-300" aria-label="Duplicate" title="Duplicate"><Copy className="h-4 w-4" /></button>
              <button onClick={() => toggleActive(t)} className="p-1.5 rounded-lg border border-gray-300" aria-label={t.isActive ? 'Deactivate' : 'Activate'} title={t.isActive ? 'Deactivate' : 'Activate'}>
                {t.isActive ? <ToggleRight className="h-4 w-4 text-green-600" /> : <ToggleLeft className="h-4 w-4" />}
              </button>
              <button onClick={() => setDialog({ kind: 'delete', template: t })} className="p-1.5 rounded-lg border border-red-200 text-red-600" aria-label="Delete" title="Delete"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>

      {dialog?.kind === 'edit' && <TemplateDialog template={dialog.template} onClose={() => setDialog(null)} onSaved={async (m) => { setNotice({ kind: 'ok', text: m }); await load() }} />}
      {dialog?.kind === 'preview' && (
        <Shell title={dialog.template.name} subtitle={dialog.template.category} onClose={() => setDialog(null)} busy={false} error={null} submitLabel="Close" onSubmit={() => setDialog(null)} wide>
          {dialog.template.defaultCoverLetter && <p className="text-sm text-gray-700 whitespace-pre-line">{dialog.template.defaultCoverLetter}</p>}
          {(dialog.template.sections ?? []).sort((a, b) => a.order - b.order).map((s) => (
            <div key={s.sectionId}>
              <p className="font-medium">{s.order}. {s.title}{s.isRequired ? ' (required)' : ''}</p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{s.defaultContent}</p>
            </div>
          ))}
        </Shell>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.template.name}`} message="The template will be deleted. Templates already used by proposals can only be deactivated." confirmLabel="Delete"
          onClose={() => setDialog(null)}
          onConfirm={async () => { await cpqProposalService.deleteTemplate(dialog.template.id); setNotice({ kind: 'ok', text: 'Template deleted' }); await load() }} />
      )}
    </div>
  )
}

function TemplateDialog({ template, onClose, onSaved }: { template: Partial<ProposalTemplate>; onClose: () => void; onSaved: (m: string) => void }) {
  const [form, setForm] = useState(template)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sections: Section[] = form.sections ?? []
  const setSections = (next: Section[]) => setForm({ ...form, sections: next.map((s, i) => ({ ...s, order: i + 1 })) })
  return (
    <Shell title={template.id ? `Edit ${template.name}` : 'New proposal template'} onClose={onClose} busy={busy} error={error} submitLabel="Save" wide
      onSubmit={async () => {
        if (!form.name?.trim()) return setError('Name is required')
        setBusy(true)
        setError(null)
        const body: Partial<ProposalTemplate> = {
          name: (form.name ?? '').trim(), description: form.description, category: form.category?.trim() || undefined,
          isActive: form.isActive ?? true, isDefault: form.isDefault ?? false, sections,
          defaultCoverLetter: form.defaultCoverLetter, defaultFooter: form.defaultFooter,
        }
        try {
          if (template.id) await cpqProposalService.updateTemplate(template.id, body)
          else await cpqProposalService.createTemplate(body)
          onClose()
          onSaved(template.id ? 'Template saved' : 'Template created')
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-gray-700">Name<input className={inputCls} value={form.name ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="block text-sm font-medium text-gray-700">Category<input className={inputCls} value={form.category ?? ''} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Premium, Standard" /></label>
      </div>
      <label className="block text-sm font-medium text-gray-700">Description<textarea rows={2} className={inputCls} value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label className="block text-sm font-medium text-gray-700">Default cover letter<textarea rows={3} className={inputCls} value={form.defaultCoverLetter ?? ''} onChange={(e) => setForm({ ...form, defaultCoverLetter: e.target.value })} /></label>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.isDefault ?? false} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} /> Default template</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-gray-700">Sections</p>
          <button type="button" className="text-sm text-blue-600 flex items-center gap-1"
            onClick={() => setSections([...sections, { sectionId: `sec-${Date.now()}`, title: '', defaultContent: '', order: sections.length + 1, isRequired: false, isEditable: true }])}>
            <Plus className="h-4 w-4" /> Add section
          </button>
        </div>
        {sections.map((s, i) => (
          <div key={s.sectionId} className="mt-2 rounded-lg border p-2 space-y-1">
            <div className="flex gap-2 items-center">
              <input className="flex-1 border rounded px-2 py-1 text-sm" placeholder="Title" value={s.title} onChange={(e) => setSections(sections.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={s.isRequired} onChange={(e) => setSections(sections.map((x, j) => (j === i ? { ...x, isRequired: e.target.checked } : x)))} /> required</label>
              <button type="button" aria-label="Remove section" className="text-red-600" onClick={() => setSections(sections.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
            </div>
            <textarea rows={3} className="w-full border rounded px-2 py-1 text-sm" placeholder="Default content" value={s.defaultContent} onChange={(e) => setSections(sections.map((x, j) => (j === i ? { ...x, defaultContent: e.target.value } : x)))} />
          </div>
        ))}
      </div>
    </Shell>
  )
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`px-3 py-1.5 rounded-lg border text-sm ${active ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300 hover:bg-gray-50'}`}>{children}</button>
  )
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200 flex items-center justify-between">
      <div><p className="text-sm text-gray-600">{label}</p><p className="text-2xl font-bold text-gray-900">{value}</p></div>
      {icon}
    </div>
  )
}
