'use client'

import { percentOf } from '@/lib/date-text';
import React, { useEffect, useState } from 'react'
import { ModalWrapper } from '@/components/ui/ModalWrapper'
import { procurementPagesService } from '@/services/procurement-pages.service'

/** A row of procurement/sourcing-strategies as the backend returns it. */
export interface SourcingStrategyRecord {
  id: string
  strategyCode?: string | null
  name: string
  description?: string | null
  category?: string | null
  strategyType: string
  status: string
  progress: number
  targetSavings: number
  achievedSavings: number
  spendUnderManagement: number
  startDate?: string | null
  targetDate?: string | null
  owner?: string | null
  notes?: string | null
  details?: Record<string, unknown> | null
  createdAt?: string
}

export const STRATEGY_STATUSES = ['planned', 'active', 'in_progress', 'on_hold', 'completed', 'cancelled'] as const

const money = (n: number) => `$${(Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const label = (s: string) => s.replace(/_/g, ' ')

export function ViewStrategyModal({
  strategy,
  onClose,
  onEdit,
}: {
  strategy: SourcingStrategyRecord | null
  onClose: () => void
  onEdit: (s: SourcingStrategyRecord) => void
}) {
  const s = strategy
  const pct = s && Number(s.targetSavings) ? percentOf(Number(s.achievedSavings), Number(s.targetSavings)) : 0
  return (
    <ModalWrapper
      isOpen={!!s}
      onClose={onClose}
      title={s?.name ?? ''}
      description={s ? `${s.strategyCode || s.id.slice(0, 8)} · ${label(s.strategyType)}` : undefined}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Close</button>
          <button onClick={() => s && onEdit(s)} className="px-4 py-2 bg-blue-600 text-white rounded-lg">
            Edit
          </button>
        </div>
      }
    >
      {s && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Field k="Category" v={s.category || '—'} />
          <Field k="Status" v={label(s.status)} />
          <Field k="Owner" v={s.owner || '—'} />
          <Field k="Progress" v={`${s.progress}%`} />
          <Field k="Spend under management" v={money(s.spendUnderManagement)} />
          <Field k="Target savings" v={money(s.targetSavings)} />
          <Field k="Achieved savings" v={`${money(s.achievedSavings)} (${pct}%)`} />
          <Field k="Dates" v={`${s.startDate || '—'} → ${s.targetDate || '—'}`} />
          <div className="col-span-2">
            <dt className="text-gray-500">Description</dt>
            <dd className="whitespace-pre-wrap">{s.description || '—'}</dd>
          </div>
          {s.notes && (
            <div className="col-span-2">
              <dt className="text-gray-500">Notes</dt>
              <dd className="whitespace-pre-wrap">{s.notes}</dd>
            </div>
          )}
        </dl>
      )}
    </ModalWrapper>
  )
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-gray-500">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  )
}

export function EditStrategyModal({
  strategy,
  onClose,
  onSaved,
}: {
  strategy: SourcingStrategyRecord | null
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    name: '',
    category: '',
    owner: '',
    status: 'planned',
    progress: '0',
    spendUnderManagement: '0',
    targetSavings: '0',
    achievedSavings: '0',
    targetDate: '',
    notes: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!strategy) return
    setError(null)
    setForm({
      name: strategy.name ?? '',
      category: strategy.category ?? '',
      owner: strategy.owner ?? '',
      status: strategy.status ?? 'planned',
      progress: String(strategy.progress ?? 0),
      spendUnderManagement: String(Number(strategy.spendUnderManagement) || 0),
      targetSavings: String(Number(strategy.targetSavings) || 0),
      achievedSavings: String(Number(strategy.achievedSavings) || 0),
      targetDate: strategy.targetDate ? String(strategy.targetDate).slice(0, 10) : '',
      notes: strategy.notes ?? '',
    })
  }, [strategy])

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [k]: e.target.value })

  const save = async () => {
    if (!strategy) return
    if (!form.name.trim()) {
      setError('Name is required.')
      return
    }
    const progress = Number(form.progress)
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      setError('Progress must be between 0 and 100.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await procurementPagesService.updateSourcingStrategy(strategy.id, {
        name: (form.name ?? '').trim(),
        category: (form.category ?? '').trim() || null,
        owner: (form.owner ?? '').trim() || null,
        status: form.status,
        progress: Math.round(progress),
        spendUnderManagement: Number(form.spendUnderManagement) || 0,
        targetSavings: Number(form.targetSavings) || 0,
        achievedSavings: Number(form.achievedSavings) || 0,
        targetDate: form.targetDate || null,
        notes: form.notes || null,
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save strategy')
    } finally {
      setBusy(false)
    }
  }

  const input = 'mt-1 w-full border rounded-lg px-3 py-2'
  return (
    <ModalWrapper
      isOpen={!!strategy}
      onClose={onClose}
      title={`Edit: ${strategy?.name ?? ''}`}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Cancel</button>
          <button onClick={save} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2">Name<input className={input} value={form.name} onChange={set('name')} /></label>
        <label>Category<input className={input} value={form.category} onChange={set('category')} /></label>
        <label>Owner<input className={input} value={form.owner} onChange={set('owner')} /></label>
        <label>
          Status
          <select className={input} value={form.status} onChange={set('status')}>
            {STRATEGY_STATUSES.map((s) => (
              <option key={s} value={s}>{label(s)}</option>
            ))}
          </select>
        </label>
        <label>Progress %<input type="number" min={0} max={100} className={input} value={form.progress} onChange={set('progress')} /></label>
        <label>Spend under management<input type="number" min={0} className={input} value={form.spendUnderManagement} onChange={set('spendUnderManagement')} /></label>
        <label>Target savings<input type="number" min={0} className={input} value={form.targetSavings} onChange={set('targetSavings')} /></label>
        <label>Achieved savings<input type="number" min={0} className={input} value={form.achievedSavings} onChange={set('achievedSavings')} /></label>
        <label>Target date<input type="date" className={input} value={form.targetDate} onChange={set('targetDate')} /></label>
        <label className="col-span-2">Notes<textarea rows={3} className={input} value={form.notes} onChange={set('notes')} /></label>
      </div>
    </ModalWrapper>
  )
}
