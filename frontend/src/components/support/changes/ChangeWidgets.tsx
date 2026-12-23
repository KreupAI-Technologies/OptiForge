'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle, Ban, CheckCircle, Clock, Eye, Loader2, Pause, Play, Plus, RefreshCw, Search, Send, ThumbsDown, ThumbsUp, X,
} from 'lucide-react'
import {
  itil,
  fmtDate,
  CHANGE_PENDING,
  CHANGE_STATUS_LABEL,
  CHANGE_STATUS_TONE,
  type ChangeRecord,
  type ChangeStatus,
} from '@/services/support-itil.service'

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const RISK_TONE: Record<string, string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-yellow-100 text-yellow-700',
  low: 'bg-green-100 text-green-700',
}

export function ChangeStatusBadge({ status }: { status: ChangeStatus }) {
  return <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${CHANGE_STATUS_TONE[status] ?? 'bg-gray-100 text-gray-700'}`}>{CHANGE_STATUS_LABEL[status] ?? status}</span>
}

type Step = 'submit' | 'approve' | 'reject' | 'start' | 'hold' | 'complete' | 'fail' | 'review' | 'cancel'

const STEP_LABEL: Record<Step, string> = {
  submit: 'Submit for Approval',
  approve: 'Approve Change',
  reject: 'Reject Change',
  start: 'Start Implementation',
  hold: 'Put On Hold',
  complete: 'Mark Implemented',
  fail: 'Mark Failed / Backed Out',
  review: 'Record Post-Implementation Review',
  cancel: 'Cancel Change',
}

/** What the person must type for the step: null = nothing, 'optional' or 'required'. */
const STEP_TEXT: Record<Step, null | 'optional' | 'required'> = {
  submit: null,
  approve: 'optional',
  reject: 'required',
  start: null,
  hold: 'required',
  complete: 'optional',
  fail: 'required',
  review: 'required',
  cancel: 'required',
}

export function stepsFor(status: ChangeStatus): Step[] {
  if (status === 'draft' || status === 'rejected') return ['submit', 'cancel']
  if (CHANGE_PENDING.includes(status)) return ['approve', 'reject', 'cancel']
  if (status === 'scheduled') return ['start', 'hold', 'cancel']
  if (status === 'on_hold') return ['start', 'cancel']
  if (status === 'implementing') return ['complete', 'fail', 'hold', 'cancel']
  if (status === 'review') return ['review']
  return []
}

const runStep = (c: ChangeRecord, step: Step, text: string) => {
  switch (step) {
    case 'submit': return itil.changes.submit(c.id)
    case 'approve': return itil.changes.approve(c.id, text || undefined)
    case 'reject': return itil.changes.reject(c.id, text)
    case 'start': return itil.changes.start(c.id)
    case 'hold': return itil.changes.hold(c.id, text)
    case 'complete': return itil.changes.complete(c.id, true, text || undefined)
    case 'fail': return itil.changes.complete(c.id, false, text)
    case 'review': return itil.changes.review(c.id, text)
    case 'cancel': return itil.changes.cancel(c.id, text)
  }
}

/** Full change record with its lifecycle actions, approvals and notes. */
export function ChangeDetailModal({ id, onClose, onChanged, initialStep }: {
  id: string
  onClose: () => void
  onChanged?: () => void
  initialStep?: Step
}) {
  const [change, setChange] = useState<ChangeRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState<Step | null>(initialStep ?? null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    try {
      setChange(await itil.changes.get(id))
    } catch (e) {
      setError(errorText(e, 'Could not load the change'))
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const doStep = async () => {
    if (!change || !step) return
    if (STEP_TEXT[step] === 'required' && !text.trim()) { setError('Please give a reason or notes.'); return }
    setBusy(true)
    setError(null)
    try {
      setChange(await runStep(change, step, text.trim()))
      setStep(null)
      setText('')
      onChanged?.()
    } catch (e) {
      setError(errorText(e, 'Could not update the change'))
    } finally {
      setBusy(false)
    }
  }

  const addNote = async () => {
    if (!note.trim()) return
    setBusy(true)
    setError(null)
    try {
      await itil.notes.add('changes', id, note.trim())
      setNote('')
      await load()
    } catch (e) {
      setError(errorText(e, 'Could not add the note'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" role="dialog" aria-modal="true">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-lg bg-white">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{change ? `${change.changeNumber} · ${change.title}` : 'Change'}</h2>
            {change && <div className="mt-1 flex gap-2"><ChangeStatusBadge status={change.status} /><span className="text-xs text-gray-500 capitalize">{change.changeType} change</span></div>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X /></Button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3 text-sm">
          {error && <div className="rounded border border-red-200 bg-red-50 p-2 text-red-700">{error}</div>}
          {!change && !error && <p className="flex items-center gap-2 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
          {change && (
            <>
              <p className="whitespace-pre-wrap text-gray-800">{change.description}</p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {[
                  ['Category', change.category],
                  ['Risk', change.riskLevel],
                  ['Impact', change.impact],
                  ['Requested by', change.requestedBy],
                  ['Assigned to', [change.assignedTo, change.assignedGroup].filter(Boolean).join(' · ')],
                  ['Planned', `${fmtDate(change.plannedStartDate)} → ${fmtDate(change.plannedEndDate)}`],
                  ['Actual start', fmtDate(change.actualStartDate)],
                  ['Actual end', fmtDate(change.actualEndDate)],
                  ['Affected items', change.affectedCIs?.join(', ')],
                ].map(([k, v]) => (
                  <div key={k}><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v || '—'}</div></div>
                ))}
              </div>
              {[['Justification', change.justification], ['Implementation plan', change.implementationPlan], ['Back-out plan', change.backoutPlan], ['Test plan', change.testPlan], ['Review', change.reviewNotes]]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k as string}><div className="text-xs font-medium text-gray-500">{k}</div><p className="whitespace-pre-wrap">{v}</p></div>
                ))}

              {(change.approvals ?? []).length > 0 && (
                <div>
                  <div className="mb-1 text-xs font-medium text-gray-500">Approvals</div>
                  <ul className="space-y-1">
                    {change.approvals!.map(a => (
                      <li key={a.id} className="flex items-center gap-2">
                        {a.decision === 'approved' ? <ThumbsUp className="h-4 w-4 text-green-600" /> : a.decision === 'rejected' ? <ThumbsDown className="h-4 w-4 text-red-600" /> : <Clock className="h-4 w-4 text-yellow-600" />}
                        <span className="font-medium">{a.approverName ?? 'Approver'}</span>
                        <span className="capitalize text-gray-600">{a.decision}</span>
                        <span className="text-gray-500">{fmtDate(a.decidedAt)}</span>
                        {a.comments && <span className="text-gray-700">— {a.comments}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {stepsFor(change.status).length > 0 && (
                <div className="rounded-lg border bg-gray-50 p-3">
                  <div className="flex flex-wrap gap-2">
                    {stepsFor(change.status).map(s => (
                      <button
                        key={s}
                        onClick={() => { setStep(s); setText(''); setError(null) }}
                        className={`rounded-lg px-3 py-1.5 text-sm font-medium ${step === s ? 'bg-blue-600 text-white' : s === 'reject' || s === 'cancel' || s === 'fail' ? 'border border-red-200 bg-white text-red-700 hover:bg-red-50' : 'border bg-white text-gray-800 hover:bg-gray-100'}`}
                      >
                        {STEP_LABEL[s]}
                      </button>
                    ))}
                  </div>
                  {step && (
                    <div className="mt-3 space-y-2">
                      {STEP_TEXT[step] && (
                        <textarea
                          value={text}
                          onChange={e => setText(e.target.value)}
                          rows={3}
                          placeholder={STEP_TEXT[step] === 'required' ? 'Reason / notes (required)' : 'Notes (optional)'}
                          className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                        />
                      )}
                      {step === 'approve' && !change.plannedStartDate && (
                        <p className="text-xs text-orange-700">Set the planned start on the change before approving it.</p>
                      )}
                      <div className="flex gap-2">
                        <Button size="sm" onClick={doStep} disabled={busy}>
                          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Confirm: {STEP_LABEL[step]}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setStep(null)}>Back</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="mb-1 text-xs font-medium text-gray-500">Activity &amp; notes</div>
                <div className="mb-2 flex gap-2">
                  <input value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note" className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm" />
                  <Button variant="outline" size="sm" onClick={addNote} disabled={busy || !note.trim()}><Send /> Add</Button>
                </div>
                <ul className="space-y-2">
                  {(change.notes ?? []).map(n => (
                    <li key={n.id} className="border-l-2 border-blue-400 pl-3">
                      <div className="text-gray-800">{n.content}</div>
                      <div className="text-xs text-gray-500">{n.author ?? 'system'} · {fmtDate(n.createdAt)}</div>
                    </li>
                  ))}
                  {(change.notes ?? []).length === 0 && <li className="text-gray-500">No notes yet.</li>}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * A list of change requests with search, status filter, stats and the
 * detail / action modal. Each change page passes its own filter.
 */
export function ChangeBoard({ title, subtitle, statuses, changeType, statusFilters, emptyText, showRequest = true }: {
  title: string
  subtitle: string
  statuses?: ChangeStatus[]
  changeType?: 'standard' | 'normal' | 'emergency'
  statusFilters?: Array<{ label: string; statuses: ChangeStatus[] }>
  emptyText: string
  showRequest?: boolean
}) {
  const [changes, setChanges] = useState<ChangeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [openStep, setOpenStep] = useState<Step | undefined>()

  const statusKey = statuses?.join(',')
  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setChanges(await itil.changes.list({ status: statusKey, changeType }))
    } catch (e) {
      setError(errorText(e, 'Could not load changes'))
    } finally {
      setLoading(false)
    }
  }, [statusKey, changeType])

  useEffect(() => { load() }, [load])

  const q = search.toLowerCase()
  const active = statusFilters?.find(f => f.label === filter)
  const shown = changes.filter(c =>
    (!active || active.statuses.includes(c.status)) &&
    (!q || [c.changeNumber, c.title, c.category, c.requestedBy, c.assignedTo].some(v => (v ?? '').toLowerCase().includes(q))),
  )

  const count = (s: ChangeStatus[]) => changes.filter(c => s.includes(c.status)).length
  const stats = [
    { label: 'Total', value: changes.length, icon: RefreshCw, tone: 'text-blue-600' },
    { label: 'Pending Approval', value: count(CHANGE_PENDING), icon: Clock, tone: 'text-yellow-600' },
    { label: 'Scheduled / In Progress', value: count(['scheduled', 'implementing', 'on_hold']), icon: Play, tone: 'text-purple-600' },
    { label: 'High Risk Open', value: changes.filter(c => c.riskLevel === 'high' && !['closed', 'cancelled', 'rejected'].includes(c.status)).length, icon: AlertTriangle, tone: 'text-red-600' },
    { label: 'Closed', value: count(['closed']), icon: CheckCircle, tone: 'text-green-600' },
  ]

  const open = (c: ChangeRecord, step?: Step) => { setOpenStep(step); setOpenId(c.id) }

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="mt-1 text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</Button>
          {showRequest && (
            <Link href="/support/changes/create" className={buttonVariants()}>
              <Plus /> Request Change
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span><button onClick={load} className="underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {stats.map(s => {
          const Icon = s.icon
          return (
            <div key={s.label} className="rounded-lg border bg-white p-3">
              <div className="flex items-center justify-between text-sm text-gray-600">{s.label}<Icon className={`h-4 w-4 ${s.tone}`} /></div>
              <div className="mt-1 text-xl font-semibold text-gray-900">{loading ? '…' : s.value}</div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border bg-white p-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search number, title, category, requester…" className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm" />
        </div>
        {statusFilters && (
          <select value={filter} onChange={e => setFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="all">All statuses</option>
            {statusFilters.map(f => <option key={f.label} value={f.label}>{f.label}</option>)}
          </select>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        {loading && changes.length === 0 ? (
          <p className="flex items-center justify-center gap-2 p-3 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        ) : shown.length === 0 ? (
          <p className="p-3 text-center text-gray-500">{changes.length ? 'No change matches your filters.' : emptyText}</p>
        ) : (
          <DataGrid search={false} emptyText={null}>
            <thead className="text-gray-600">
              <tr>
                <th>Change</th><th>Type</th><th>Risk</th><th>Status</th>
                <th>Planned</th><th>Requested by</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(c => (
                <tr key={c.id}>
                  <td>
                    <div className="font-mono text-xs text-gray-500">{c.changeNumber}</div>
                    <div className="font-medium text-gray-900">{c.title}</div>
                    {c.category && <div className="text-xs text-gray-500">{c.category}</div>}
                  </td>
                  <td className="capitalize">{c.changeType}</td>
                  <td><span className={`rounded px-2 py-1 text-xs font-medium capitalize ${RISK_TONE[c.riskLevel] ?? ''}`}>{c.riskLevel}</span></td>
                  <td><ChangeStatusBadge status={c.status} /></td>
                  <td className="text-gray-700">{fmtDate(c.plannedStartDate)}</td>
                  <td className="text-gray-700">{c.requestedBy ?? '—'}</td>
                  <td>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => open(c)} className="h-7 w-7" title="View details"><Eye /></Button>
                      {CHANGE_PENDING.includes(c.status) && (
                        <>
                          <Button variant="ghost" size="icon" onClick={() => open(c, 'approve')} className="h-7 w-7" title="Approve"><ThumbsUp /></Button>
                          <Button variant="ghost" size="icon" onClick={() => open(c, 'reject')} className="h-7 w-7" title="Reject"><ThumbsDown /></Button>
                        </>
                      )}
                      {(c.status === 'scheduled' || c.status === 'on_hold') && (
                        <Button variant="ghost" size="icon" onClick={() => open(c, 'start')} className="h-7 w-7" title="Start implementation"><Play /></Button>
                      )}
                      {(c.status === 'scheduled' || c.status === 'implementing') && (
                        <Button variant="ghost" size="icon" onClick={() => open(c, 'hold')} className="h-7 w-7" title="Put on hold"><Pause /></Button>
                      )}
                      {c.status === 'draft' && (
                        <Button variant="ghost" size="icon" onClick={() => open(c, 'submit')} className="h-7 w-7" title="Submit for approval"><Send /></Button>
                      )}
                      {c.status === 'review' && (
                        <Button variant="ghost" size="icon" onClick={() => open(c, 'review')} className="h-7 w-7" title="Record review"><CheckCircle /></Button>
                      )}
                      {!['closed', 'cancelled', 'review'].includes(c.status) && (
                        <Button variant="ghost" size="icon" onClick={() => open(c, 'cancel')} className="h-7 w-7" title="Cancel"><Ban /></Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </div>

      {openId && <ChangeDetailModal id={openId} initialStep={openStep} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}
