'use client'

import { useCallback, useEffect, useState } from 'react'
import { Search, Plus, AlertCircle, CheckCircle, Clock, Database, Server, Network, Shield, Loader2, X, Eye } from 'lucide-react'
import { itil, type KnownErrorInput, type KnownErrorRecord } from '@/services/support-itil.service'

const STATUSES = ['Active', 'Monitoring', 'Resolved']
const SEVERITIES = ['low', 'medium', 'high', 'critical']
const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm'

const severityTone = (s: string) => ({
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  low: 'bg-blue-100 text-blue-800 border-blue-200',
}[s] ?? 'bg-gray-100 text-gray-800 border-gray-200')

const statusTone = (s: string) => ({
  Active: 'bg-green-100 text-green-800 border-green-200',
  Monitoring: 'bg-blue-100 text-blue-800 border-blue-200',
  Resolved: 'bg-gray-100 text-gray-800 border-gray-200',
}[s] ?? 'bg-gray-100 text-gray-800 border-gray-200')

const categoryIcon = (c: string | null) => {
  switch (c) {
    case 'Database': return <Database className="h-4 w-4" />
    case 'Network': return <Network className="h-4 w-4" />
    case 'Security': return <Shield className="h-4 w-4" />
    default: return <Server className="h-4 w-4" />
  }
}

interface Form {
  id: string | null
  title: string
  description: string
  workaround: string
  status: string
  category: string
  severity: string
  affectedSystems: string
  relatedProblems: string
  affectedUsers: string
}

const EMPTY: Form = { id: null, title: '', description: '', workaround: '', status: 'Active', category: '', severity: 'medium', affectedSystems: '', relatedProblems: '', affectedUsers: '0' }
const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean)

export default function KnownErrors() {
  const [errors, setErrors] = useState<KnownErrorRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [form, setForm] = useState<Form | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<KnownErrorRecord | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setErrors(await itil.knownErrors.list())
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load known errors')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const categories = Array.from(new Set(errors.map(e => e.category).filter((c): c is string => !!c))).sort()
  const q = searchQuery.toLowerCase()
  const shown = errors.filter(e =>
    (!q || [e.title, e.errorId, e.description, e.workaround].some(v => (v ?? '').toLowerCase().includes(q))) &&
    (statusFilter === 'all' || e.status === statusFilter) &&
    (categoryFilter === 'all' || e.category === categoryFilter),
  )

  const edit = (e?: KnownErrorRecord) => {
    setFormError(null)
    setViewing(null)
    setForm(e ? {
      id: e.id,
      title: e.title,
      description: e.description ?? '',
      workaround: e.workaround ?? '',
      status: e.status,
      category: e.category ?? '',
      severity: e.severity,
      affectedSystems: (e.affectedSystems ?? []).join(', '),
      relatedProblems: (e.relatedProblems ?? []).join(', '),
      affectedUsers: String(e.affectedUsers ?? 0),
    } : { ...EMPTY })
  }

  const save = async () => {
    if (!form) return
    if (!form.title.trim()) { setFormError('Give the error a title.'); return }
    if (!form.workaround.trim() && form.status === 'Active') { setFormError('An active known error needs a workaround.'); return }
    setSaving(true)
    setFormError(null)
    const body: KnownErrorInput = {
      title: (form.title ?? '').trim(),
      description: (form.description ?? '').trim() || null,
      workaround: (form.workaround ?? '').trim() || null,
      status: form.status,
      category: (form.category ?? '').trim() || null,
      severity: form.severity,
      affectedSystems: list(form.affectedSystems),
      relatedProblems: list(form.relatedProblems),
      affectedUsers: Math.max(0, Number(form.affectedUsers) || 0),
    }
    try {
      if (form.id) await itil.knownErrors.update(form.id, body)
      else await itil.knownErrors.create(body)
      setForm(null)
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save the known error')
    } finally {
      setSaving(false)
    }
  }

  const stats = [
    { label: 'Total', value: errors.length, icon: AlertCircle, tone: 'text-purple-600' },
    { label: 'Active', value: errors.filter(e => e.status === 'Active').length, icon: AlertCircle, tone: 'text-green-600' },
    { label: 'Monitoring', value: errors.filter(e => e.status === 'Monitoring').length, icon: Clock, tone: 'text-blue-600' },
    { label: 'Resolved', value: errors.filter(e => e.status === 'Resolved').length, icon: CheckCircle, tone: 'text-gray-600' },
  ]

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Known Error Database</h1>
          <p className="text-gray-600 mt-1">Documented errors with workarounds and solutions</p>
        </div>
        <button onClick={() => edit()} className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg hover:from-purple-700 hover:to-indigo-700">
          <Plus className="h-4 w-4 inline mr-2" />
          Document New Error
        </button>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{loadError}</span><button onClick={load} className="underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {stats.map(s => {
          const Icon = s.icon
          return (
            <div key={s.label} className="rounded-lg border bg-white p-3 shadow-sm">
              <div className="flex items-center justify-between text-sm text-gray-600">{s.label}<Icon className={`h-4 w-4 ${s.tone}`} /></div>
              <div className="mt-1 text-2xl font-bold text-gray-900">{loading ? '…' : s.value}</div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border bg-white p-3 shadow-sm md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search known errors…" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
          <option value="all">All statuses</option>
          {STATUSES.map(s => <option key={s}>{s}</option>)}
        </select>
        <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
          <option value="all">All categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div className="space-y-2">
        {loading && errors.length === 0 && <p className="flex items-center justify-center gap-2 p-10 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</p>}
        {!loading && shown.length === 0 && (
          <p className="rounded-lg border bg-white p-10 text-center text-gray-500">{errors.length ? 'No known error matches your filters.' : 'No known errors documented yet.'}</p>
        )}
        {shown.map(e => (
          <div key={e.id} className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-gray-500">{e.errorId ?? '—'}</span>
                  <span className={`rounded border px-2 py-0.5 text-xs font-medium ${statusTone(e.status)}`}>{e.status}</span>
                  <span className={`rounded border px-2 py-0.5 text-xs font-medium capitalize ${severityTone(e.severity)}`}>{e.severity}</span>
                  {e.category && <span className="flex items-center gap-1 text-xs text-gray-600">{categoryIcon(e.category)} {e.category}</span>}
                </div>
                <h3 className="font-semibold text-gray-900">{e.title}</h3>
                {e.description && <p className="mt-1 line-clamp-2 text-sm text-gray-600">{e.description}</p>}
                {e.workaround && <p className="mt-2 rounded bg-yellow-50 p-2 text-sm text-yellow-900"><strong>Workaround:</strong> {e.workaround}</p>}
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-500">
                  {e.documentedBy && <span>Documented by {e.documentedBy}{e.documentedDate ? ` on ${e.documentedDate}` : ''}</span>}
                  {(e.relatedProblems ?? []).length > 0 && <span>Problems: {e.relatedProblems!.join(', ')}</span>}
                  {e.affectedUsers > 0 && <span>{e.affectedUsers} users affected</span>}
                </div>
              </div>
              <button onClick={() => setViewing(e)} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50">
                <Eye className="h-4 w-4" /> View
              </button>
            </div>
          </div>
        ))}
      </div>

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-3">
              <h2 className="text-lg font-semibold">{viewing.errorId} · {viewing.title}</h2>
              <button onClick={() => setViewing(null)} className="rounded p-1 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5 text-gray-500" /></button>
            </div>
            <div className="space-y-3 overflow-y-auto px-5 py-4 text-sm">
              <div className="flex gap-2">
                <span className={`rounded border px-2 py-0.5 text-xs font-medium ${statusTone(viewing.status)}`}>{viewing.status}</span>
                <span className={`rounded border px-2 py-0.5 text-xs font-medium capitalize ${severityTone(viewing.severity)}`}>{viewing.severity}</span>
              </div>
              {[['Description', viewing.description], ['Workaround', viewing.workaround], ['Category', viewing.category],
                ['Affected systems', (viewing.affectedSystems ?? []).join(', ')], ['Related problems', (viewing.relatedProblems ?? []).join(', ')],
                ['Affected users', String(viewing.affectedUsers ?? 0)], ['Documented', [viewing.documentedBy, viewing.documentedDate].filter(Boolean).join(' · ')],
                ['Last updated', viewing.lastUpdated]].map(([k, v]) => (
                <div key={k as string}><div className="text-xs font-medium text-gray-500">{k}</div><p className="whitespace-pre-wrap">{v || '—'}</p></div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-3">
              <button onClick={() => setViewing(null)} className="rounded-lg border px-4 py-2 text-sm">Close</button>
              <button onClick={() => edit(viewing)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white">Edit</button>
            </div>
          </div>
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-3">
              <h2 className="text-lg font-semibold">{form.id ? 'Edit Known Error' : 'Document New Error'}</h2>
              <button onClick={() => setForm(null)} className="rounded p-1 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5 text-gray-500" /></button>
            </div>
            <div className="space-y-3 overflow-y-auto px-5 py-4">
              {formError && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{formError}</div>}
              <input className={field} placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
              <textarea className={field} rows={3} placeholder="Description / symptoms" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              <textarea className={field} rows={3} placeholder="Workaround" value={form.workaround} onChange={e => setForm({ ...form, workaround: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <select className={field} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
                <select className={field} value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}>{SEVERITIES.map(s => <option key={s} value={s}>{s}</option>)}</select>
                <input className={field} placeholder="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
              </div>
              <input className={field} placeholder="Affected systems (comma separated)" value={form.affectedSystems} onChange={e => setForm({ ...form, affectedSystems: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <input className={field} placeholder="Related problems, e.g. PRB000012" value={form.relatedProblems} onChange={e => setForm({ ...form, relatedProblems: e.target.value })} />
                <input className={field} type="number" min={0} placeholder="Affected users" value={form.affectedUsers} onChange={e => setForm({ ...form, affectedUsers: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-3">
              <button onClick={() => setForm(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
              <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
