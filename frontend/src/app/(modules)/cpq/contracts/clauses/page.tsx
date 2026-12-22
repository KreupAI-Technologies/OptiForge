'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileText, Search, Download, Plus, Eye, Edit, Lock, CheckCircle, TrendingUp, Copy, FilePlus, Power } from 'lucide-react'
import { cpqContractService, Contract, ContractClause } from '@/services/cpq/cpq-contract.service'
import { errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, Shell, inputCls, day } from '@/components/cpq/CpqUi'

const TYPES: { value: ContractClause['clauseType']; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'legal_required', label: 'Legally required' },
  { value: 'optional', label: 'Optional' },
  { value: 'custom', label: 'Custom' },
]

type Dialog = null | { kind: 'edit'; clause: Partial<ContractClause> } | { kind: 'preview' | 'add'; clause: ContractClause }

export default function CPQContractsClausesPage() {
  const [clauses, setClauses] = useState<ContractClause[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [category, setCategory] = useState<string>('')
  const [requiredOnly, setRequiredOnly] = useState(false)
  const [showInactive, setShowInactive] = useState(false)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setClauses(await cpqContractService.findAllClauses())
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load clauses') })
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const categories = useMemo(() => [...new Set(clauses.map((c) => c.category).filter(Boolean) as string[])].sort(), [clauses])
  const shown = clauses.filter((c) => {
    const term = search.trim().toLowerCase()
    return (
      (showInactive || c.isActive) &&
      (!category || c.category === category) &&
      (!requiredOnly || c.clauseType === 'legal_required') &&
      (!term || [c.name, c.content, c.category, ...(c.tags ?? [])].some((v) => v?.toLowerCase().includes(term)))
    )
  })

  const toggleActive = async (c: ContractClause) => {
    try {
      await cpqContractService.updateClause(c.id, { isActive: !c.isActive })
      setNotice({ kind: 'ok', text: `"${c.name}" ${c.isActive ? 'deactivated' : 'activated'}` })
      await load()
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    }
  }

  return (
    <div className="w-full h-full px-4 py-2">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="mb-3 flex justify-end gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive
        </label>
        <button
          onClick={() =>
            exportToCsv('contract-clauses', shown.map((c) => ({ name: c.name, category: c.category ?? '', type: c.clauseType, active: c.isActive, usage: c.usageCount, tags: (c.tags ?? []).join('; '), content: c.content })))
          }
          disabled={!shown.length}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export
        </button>
        <button onClick={() => setDialog({ kind: 'edit', clause: { clauseType: 'standard', isActive: true } })} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
          <Plus className="h-4 w-4" /> Create Clause
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <Stat icon={<FileText className="h-8 w-8 text-blue-600" />} label="Total clauses" value={clauses.length} />
        <Stat icon={<Lock className="h-8 w-8 text-red-600" />} label="Legally required" value={clauses.filter((c) => c.clauseType === 'legal_required').length} />
        <Stat icon={<CheckCircle className="h-8 w-8 text-green-600" />} label="Active" value={clauses.filter((c) => c.isActive).length} />
        <Stat icon={<TrendingUp className="h-8 w-8 text-purple-600" />} label="Times used" value={clauses.reduce((s, c) => s + Number(c.usageCount || 0), 0)} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <button onClick={() => setCategory('')} className={`px-3 py-1.5 rounded-lg border text-sm ${!category ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300'}`}>
          All Clauses ({clauses.length})
        </button>
        {categories.map((c) => (
          <button key={c} onClick={() => setCategory(c)} className={`px-3 py-1.5 rounded-lg border text-sm capitalize ${category === c ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300'}`}>
            {c} ({clauses.filter((x) => x.category === c).length})
          </button>
        ))}
        <button onClick={() => setRequiredOnly((v) => !v)} className={`px-3 py-1.5 rounded-lg border text-sm ${requiredOnly ? 'bg-red-100 border-red-200 text-red-700' : 'bg-white border-gray-300'}`}>
          Required only
        </button>
        <div className="relative ml-auto w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search clauses…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>

      {loading && <p className="text-sm text-gray-500">Loading clauses…</p>}
      {!loading && !shown.length && <p className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">No clauses found.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {shown.map((c) => (
          <div key={c.id} className={`bg-white rounded-lg border p-4 ${c.isActive ? 'border-gray-200' : 'border-gray-200 opacity-60'}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-gray-900">{c.name}</h3>
                <p className="text-xs text-gray-500 capitalize">
                  {c.category || 'uncategorised'} · {TYPES.find((t) => t.value === c.clauseType)?.label} · used {c.usageCount}× · updated {day(c.updatedAt)}
                </p>
              </div>
              {c.clauseType === 'legal_required' && <Lock className="h-4 w-4 text-red-600" />}
            </div>
            <p className="mt-2 text-sm text-gray-700 line-clamp-3 whitespace-pre-line">{c.content}</p>
            {!!c.tags?.length && <p className="mt-2 text-xs text-gray-500">{(c.tags ?? []).map((t) => `#${t}`).join(' ')}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => setDialog({ kind: 'add', clause: c })} disabled={!c.isActive} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-50">
                <FilePlus className="h-4 w-4" /> Add to Contract
              </button>
              <button onClick={() => setDialog({ kind: 'preview', clause: c })} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 flex items-center gap-1">
                <Eye className="h-4 w-4" /> Preview
              </button>
              <button onClick={() => setDialog({ kind: 'edit', clause: c })} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 flex items-center gap-1">
                <Edit className="h-4 w-4" /> Edit
              </button>
              <button
                onClick={() => setDialog({ kind: 'edit', clause: { name: `${c.name} (copy)`, content: c.content, category: c.category, tags: c.tags, clauseType: c.clauseType, isActive: true } })}
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 flex items-center gap-1"
              >
                <Copy className="h-4 w-4" /> Duplicate
              </button>
              <button onClick={() => toggleActive(c)} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 flex items-center gap-1">
                <Power className="h-4 w-4" /> {c.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {dialog?.kind === 'edit' && (
        <ClauseDialog clause={dialog.clause} onClose={() => setDialog(null)} onSaved={async (msg) => { setNotice({ kind: 'ok', text: msg }); await load() }} />
      )}
      {dialog?.kind === 'preview' && (
        <Shell title={dialog.clause.name} subtitle={dialog.clause.category} onClose={() => setDialog(null)} busy={false} error={null} submitLabel="Close" onSubmit={() => setDialog(null)} wide>
          <p className="text-sm text-gray-800 whitespace-pre-line">{dialog.clause.content}</p>
        </Shell>
      )}
      {dialog?.kind === 'add' && (
        <AddToContractDialog clause={dialog.clause} onClose={() => setDialog(null)} onDone={async (c) => { setNotice({ kind: 'ok', text: `Added to ${c.contractNumber}` }); await load() }} />
      )}
    </div>
  )
}

function ClauseDialog({ clause, onClose, onSaved }: { clause: Partial<ContractClause>; onClose: () => void; onSaved: (msg: string) => void }) {
  const [form, setForm] = useState({ ...clause, tagsText: (clause.tags ?? []).join(', ') })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Shell title={clause.id ? `Edit ${clause.name}` : 'New clause'} onClose={onClose} busy={busy} error={error} submitLabel="Save" wide
      onSubmit={async () => {
        if (!form.name?.trim() || !form.content?.trim()) return setError('Name and text are required')
        setBusy(true)
        setError(null)
        const body = {
          name: (form.name ?? '').trim(),
          content: form.content,
          category: form.category?.trim() || undefined,
          clauseType: form.clauseType,
          isActive: form.isActive ?? true,
          tags: (form.tagsText ?? '').split(',').map((t) => t.trim()).filter(Boolean),
        }
        try {
          if (clause.id) await cpqContractService.updateClause(clause.id, body)
          else await cpqContractService.createClause(body)
          onClose()
          onSaved(clause.id ? 'Clause saved' : 'Clause created')
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}>
      <label className="block text-sm font-medium text-gray-700">Name<input className={inputCls} value={form.name ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-gray-700">Category<input className={inputCls} value={form.category ?? ''} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. payment, warranty, liability" /></label>
        <label className="block text-sm font-medium text-gray-700">Type
          <select className={inputCls} value={form.clauseType} onChange={(e) => setForm({ ...form, clauseType: e.target.value as ContractClause['clauseType'] })}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium text-gray-700">Tags (comma separated)<input className={inputCls} value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} /></label>
      <label className="block text-sm font-medium text-gray-700">Clause text<textarea rows={10} className={inputCls} value={form.content ?? ''} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
    </Shell>
  )
}

function AddToContractDialog({ clause, onClose, onDone }: { clause: ContractClause; onClose: () => void; onDone: (c: Contract) => void }) {
  const [drafts, setDrafts] = useState<Contract[]>([])
  const [contractId, setContractId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    cpqContractService.findAllContracts({ status: 'Draft' }).then(setDrafts).catch((err) => setError(errorText(err)))
  }, [])
  return (
    <Shell title={`Add "${clause.name}" to a contract`} subtitle="Clauses can be added to draft contracts" onClose={onClose} busy={busy} error={error} submitLabel="Add clause"
      onSubmit={async () => {
        if (!contractId) return setError('Pick a draft contract')
        setBusy(true)
        setError(null)
        try {
          const c = await cpqContractService.addClause(contractId, clause.id)
          onClose()
          onDone(c)
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}>
      <label className="block text-sm font-medium text-gray-700">Draft contract
        <select className={inputCls} value={contractId} onChange={(e) => setContractId(e.target.value)}>
          <option value="">Select…</option>
          {drafts.map((c) => <option key={c.id} value={c.id}>{c.contractNumber} · {c.name} · {c.customerName}</option>)}
        </select>
      </label>
      {!drafts.length && <p className="text-sm text-gray-500">There are no draft contracts.</p>}
    </Shell>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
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
