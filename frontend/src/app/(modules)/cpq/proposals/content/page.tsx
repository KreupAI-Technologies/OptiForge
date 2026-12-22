'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileText, Search, Plus, Edit, Trash2, Eye, Copy, Image, Video, Folder, TrendingUp, Download, FilePlus, Power, Paperclip } from 'lucide-react'
import { cpqProposalService, ContentLibraryItem, ContentType, Proposal } from '@/services/cpq/cpq-proposal.service'
import { apiClient, errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, Shell, ConfirmDialog, inputCls, day } from '@/components/cpq/CpqUi'

const TYPES: { value: ContentType; label: string }[] = [
  { value: 'text_block', label: 'Text blocks' },
  { value: 'image', label: 'Images' },
  { value: 'document', label: 'Documents' },
  { value: 'video', label: 'Videos' },
  { value: 'case_study', label: 'Case studies' },
  { value: 'testimonial', label: 'Testimonials' },
]

type Dialog = null | { kind: 'edit'; item: Partial<ContentLibraryItem> } | { kind: 'view' | 'delete' | 'add'; item: ContentLibraryItem }

/** Absolute link to a stored file (attachments download) or an external URL. */
const fileHref = (url?: string) => (url && url.startsWith('/attachments/') ? `${apiClient.defaults.baseURL ?? ''}${url}` : url)

export default function CPQProposalsContentPage() {
  const [items, setItems] = useState<ContentLibraryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [type, setType] = useState<ContentType | ''>('')
  const [category, setCategory] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await cpqProposalService.findAllContentLibraryItems())
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load the content library') })
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const categories = useMemo(() => [...new Set(items.map((i) => i.category).filter(Boolean) as string[])].sort(), [items])
  const term = search.trim().toLowerCase()
  const shown = items.filter(
    (i) =>
      (showInactive || i.isActive) &&
      (!type || i.contentType === type) &&
      (!category || i.category === category) &&
      (!term || [i.name, i.description, i.content, ...(i.tags ?? [])].some((v) => v?.toLowerCase().includes(term))),
  )

  const toggle = async (i: ContentLibraryItem) => {
    try {
      await cpqProposalService.updateContentLibraryItem(i.id, { isActive: !i.isActive })
      setNotice({ kind: 'ok', text: `${i.name} ${i.isActive ? 'archived' : 'restored'}` })
      await load()
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    }
  }

  return (
    <div className="w-full h-full px-4 py-2">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="mb-3 flex justify-end gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show archived</label>
        <button onClick={() => exportToCsv('proposal-content', shown.map((i) => ({ name: i.name, type: i.contentType, category: i.category ?? '', tags: (i.tags ?? []).join('; '), usage: i.usageCount, active: i.isActive, file: i.fileUrl ?? '' })))}
          disabled={!shown.length} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50">
          <Download className="h-4 w-4" /> Export
        </button>
        <button onClick={() => setDialog({ kind: 'edit', item: { contentType: 'text_block', isActive: true } })} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
          <Plus className="h-4 w-4" /> Add Content
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        <Stat label="Items" value={items.length} icon={<Folder className="h-7 w-7 text-blue-600" />} />
        <Stat label="Text blocks" value={items.filter((i) => i.contentType === 'text_block').length} icon={<FileText className="h-7 w-7 text-gray-600" />} />
        <Stat label="Media" value={items.filter((i) => ['image', 'video', 'document'].includes(i.contentType)).length} icon={<Image className="h-7 w-7 text-purple-600" />} />
        <Stat label="Times used" value={items.reduce((s, i) => s + Number(i.usageCount || 0), 0)} icon={<TrendingUp className="h-7 w-7 text-green-600" />} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <Tab active={!type} onClick={() => setType('')}>All Content ({items.length})</Tab>
        {TYPES.map((t) => <Tab key={t.value} active={type === t.value} onClick={() => setType(t.value)}>{t.label} ({items.filter((i) => i.contentType === t.value).length})</Tab>)}
        {categories.length > 0 && (
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <div className="relative ml-auto w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search content…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>

      {loading && <p className="text-sm text-gray-500">Loading content…</p>}
      {!loading && !shown.length && <p className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">No content found.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {shown.map((i) => (
          <div key={i.id} className={`bg-white rounded-lg border border-gray-200 p-4 ${i.isActive ? '' : 'opacity-60'}`}>
            <div className="flex items-start gap-2">
              {i.contentType === 'video' ? <Video className="h-5 w-5 text-purple-600" /> : i.contentType === 'image' ? <Image className="h-5 w-5 text-blue-600" /> : <FileText className="h-5 w-5 text-gray-600" />}
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">{i.name}</h3>
                <p className="text-xs text-gray-500">{TYPES.find((t) => t.value === i.contentType)?.label}{i.category ? ` · ${i.category}` : ''} · used {i.usageCount}× · {day(i.updatedAt)}</p>
              </div>
            </div>
            {i.description && <p className="mt-2 text-sm text-gray-600 line-clamp-2">{i.description}</p>}
            {i.fileUrl && <a href={fileHref(i.fileUrl)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-blue-600 underline"><Paperclip className="h-3 w-3" /> File</a>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => setDialog({ kind: 'add', item: i })} disabled={!i.isActive} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-50"><FilePlus className="h-4 w-4" /> Add to proposal</button>
              <button onClick={() => setDialog({ kind: 'view', item: i })} className="p-1.5 rounded-lg border border-gray-300" aria-label="View" title="View"><Eye className="h-4 w-4" /></button>
              <button onClick={() => setDialog({ kind: 'edit', item: i })} className="p-1.5 rounded-lg border border-gray-300" aria-label="Edit" title="Edit"><Edit className="h-4 w-4" /></button>
              <button onClick={() => setDialog({ kind: 'edit', item: { name: `${i.name} (copy)`, description: i.description, contentType: i.contentType, category: i.category, tags: i.tags, content: i.content, fileUrl: i.fileUrl, isActive: true } })}
                className="p-1.5 rounded-lg border border-gray-300" aria-label="Duplicate" title="Duplicate"><Copy className="h-4 w-4" /></button>
              <button onClick={() => toggle(i)} className="p-1.5 rounded-lg border border-gray-300" aria-label={i.isActive ? 'Archive' : 'Restore'} title={i.isActive ? 'Archive' : 'Restore'}><Power className="h-4 w-4" /></button>
              <button onClick={() => setDialog({ kind: 'delete', item: i })} className="p-1.5 rounded-lg border border-red-200 text-red-600" aria-label="Delete" title="Delete"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>

      {dialog?.kind === 'edit' && <ContentDialog item={dialog.item} onClose={() => setDialog(null)} onSaved={async (m) => { setNotice({ kind: 'ok', text: m }); await load() }} />}
      {dialog?.kind === 'view' && (
        <Shell title={dialog.item.name} subtitle={dialog.item.description} onClose={() => setDialog(null)} busy={false} error={null} submitLabel="Close" onSubmit={() => setDialog(null)} wide>
          {dialog.item.content && <p className="text-sm text-gray-800 whitespace-pre-line">{dialog.item.content}</p>}
          {dialog.item.fileUrl && <a className="text-sm text-blue-600 underline" href={fileHref(dialog.item.fileUrl)} target="_blank" rel="noreferrer">Open the file</a>}
        </Shell>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.item.name}`} message="This content item will be deleted from the library. Proposals that already include it keep their copy." confirmLabel="Delete"
          onClose={() => setDialog(null)}
          onConfirm={async () => { await cpqProposalService.deleteContentLibraryItem(dialog.item.id); setNotice({ kind: 'ok', text: 'Content deleted' }); await load() }} />
      )}
      {dialog?.kind === 'add' && <AddToProposal item={dialog.item} onClose={() => setDialog(null)} onDone={async (p) => { setNotice({ kind: 'ok', text: `Added to ${p.proposalNumber}` }); await load() }} />}
    </div>
  )
}

function ContentDialog({ item, onClose, onSaved }: { item: Partial<ContentLibraryItem>; onClose: () => void; onSaved: (m: string) => void }) {
  const [form, setForm] = useState({ ...item, tagsText: (item.tags ?? []).join(', ') })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Shell title={item.id ? `Edit ${item.name}` : 'Add content'} onClose={onClose} busy={busy} error={error} submitLabel="Save" wide
      onSubmit={async () => {
        if (!form.name?.trim()) return setError('Name is required')
        if (!form.content?.trim() && !form.fileUrl?.trim() && !file) return setError('Add text, a link or a file')
        setBusy(true)
        setError(null)
        const body: Partial<ContentLibraryItem> = {
          name: (form.name ?? '').trim(), description: form.description, contentType: form.contentType, category: form.category?.trim() || undefined,
          tags: (form.tagsText ?? '').split(',').map((t) => t.trim()).filter(Boolean), content: form.content, fileUrl: form.fileUrl || undefined, isActive: form.isActive ?? true,
        }
        try {
          const saved = item.id ? await cpqProposalService.updateContentLibraryItem(item.id, body) : await cpqProposalService.createContentLibraryItem(body)
          if (file) {
            const fd = new FormData()
            fd.append('file', file)
            fd.append('entityType', 'cpq_content')
            fd.append('entityId', saved.id)
            const { data } = await apiClient.post('/attachments', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
            await cpqProposalService.updateContentLibraryItem(saved.id, { fileUrl: `/attachments/${data.id}/download` })
          }
          onClose()
          onSaved(item.id ? 'Content saved' : 'Content added')
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-gray-700">Name<input className={inputCls} value={form.name ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="block text-sm font-medium text-gray-700">Type
          <select className={inputCls} value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value as ContentType })}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">Category<input className={inputCls} value={form.category ?? ''} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
        <label className="block text-sm font-medium text-gray-700">Tags (comma separated)<input className={inputCls} value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} /></label>
      </div>
      <label className="block text-sm font-medium text-gray-700">Description<input className={inputCls} value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label className="block text-sm font-medium text-gray-700">Text<textarea rows={6} className={inputCls} value={form.content ?? ''} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-gray-700">Link (URL)<input className={inputCls} value={form.fileUrl ?? ''} onChange={(e) => setForm({ ...form, fileUrl: e.target.value })} placeholder="https://…" /></label>
        <label className="block text-sm font-medium text-gray-700">Or upload a file<input type="file" className={inputCls} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      </div>
    </Shell>
  )
}

function AddToProposal({ item, onClose, onDone }: { item: ContentLibraryItem; onClose: () => void; onDone: (p: Proposal) => void }) {
  const [drafts, setDrafts] = useState<Proposal[]>([])
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    cpqProposalService.findAllProposals({ status: 'Draft' }).then(setDrafts).catch((e) => setError(errorText(e)))
  }, [])
  return (
    <Shell title={`Add "${item.name}" to a proposal`} subtitle="Content can be added to draft proposals" onClose={onClose} busy={busy} error={error} submitLabel="Add"
      onSubmit={async () => {
        const p = drafts.find((d) => d.id === id)
        if (!p) return setError('Pick a draft proposal')
        setBusy(true)
        setError(null)
        try {
          const sections = p.sections ?? []
          const updated = await cpqProposalService.updateProposal(p.id, {
            sections: [...sections, { sectionId: `lib-${item.id}-${Date.now()}`, title: item.name, content: item.content ?? item.fileUrl ?? '', order: sections.length + 1, isVisible: true }],
          })
          await cpqProposalService.useContentLibraryItem(item.id)
          onClose()
          onDone(updated)
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}>
      <select className={inputCls} value={id} onChange={(e) => setId(e.target.value)}>
        <option value="">Select…</option>
        {drafts.map((d) => <option key={d.id} value={d.id}>{d.proposalNumber} · {d.name} · {d.customerName}</option>)}
      </select>
      {!drafts.length && <p className="text-sm text-gray-500">There are no draft proposals.</p>}
    </Shell>
  )
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className={`px-3 py-1.5 rounded-lg border text-sm ${active ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300 hover:bg-gray-50'}`}>{children}</button>
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg p-3 border border-gray-200 flex items-center justify-between">
      <div><p className="text-xs text-gray-600">{label}</p><p className="text-2xl font-bold text-gray-900">{value}</p></div>
      {icon}
    </div>
  )
}
