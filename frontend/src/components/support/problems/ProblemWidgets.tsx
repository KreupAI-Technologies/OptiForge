'use client'

import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react'
import { Loader2, Send, X } from 'lucide-react'
import {
  itil,
  fmtDate,
  PROBLEM_STATUS_LABEL,
  RCA_METHODS,
  type ProblemRecord,
} from '@/services/support-itil.service'
import { ListSelect } from '@/components/ui/ListSelect'
import { listStart } from '@/lib/option-lists'

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm'

export const PROBLEM_STATUS_TONE: Record<ProblemRecord['status'], string> = {
  logged: 'bg-gray-100 text-gray-700',
  assigned: 'bg-blue-100 text-blue-700',
  investigating: 'bg-blue-100 text-blue-700',
  known_error: 'bg-yellow-100 text-yellow-800',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-500',
}

export function ProblemStatusBadge({ status }: { status: ProblemRecord['status'] }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${PROBLEM_STATUS_TONE[status] ?? 'bg-gray-100'}`}>{PROBLEM_STATUS_LABEL[status] ?? status}</span>
}

type Step = 'rca' | 'rootCause' | 'resolve' | 'close'

const stepsFor = (s: ProblemRecord['status']): Step[] =>
  s === 'logged' || s === 'assigned' ? ['rca', 'rootCause']
    : s === 'investigating' ? ['rootCause', 'resolve']
    : s === 'known_error' ? ['resolve']
    : s === 'resolved' ? ['close']
    : []

const STEP_LABEL: Record<Step, string> = {
  rca: 'Start Root Cause Analysis',
  rootCause: 'Record Root Cause',
  resolve: 'Resolve Problem',
  close: 'Close Problem',
}

/** A problem with its RCA / known-error / resolution steps and notes. */
export function ProblemDetailModal({ id, onClose, onChanged, initialStep }: {
  id: string
  onClose: () => void
  onChanged?: () => void
  initialStep?: Step
}) {
  const [problem, setProblem] = useState<ProblemRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState<Step | null>(initialStep ?? null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [rca, setRca] = useState({ analyst: '', method: RCA_METHODS[0], assignedGroup: '' })
  const [rc, setRc] = useState({ rootCause: '', workaround: '', documentKnownError: true, severity: listStart('severity') })
  const [resolution, setResolution] = useState('')

  const load = useCallback(async () => {
    try {
      const p = await itil.problems.get(id)
      setProblem(p)
      setRc(r => ({ ...r, rootCause: r.rootCause || p.rootCause || '', workaround: r.workaround || p.workaround || '' }))
    } catch (e) {
      setError(errorText(e, 'Could not load the problem'))
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const run = async () => {
    if (!problem || !step) return
    setError(null)
    if (step === 'rca' && !rca.analyst.trim()) { setError('Name the analyst.'); return }
    if (step === 'rootCause' && !rc.rootCause.trim()) { setError('Describe the root cause.'); return }
    setBusy(true)
    try {
      const next =
        step === 'rca' ? await itil.problems.startRca(id, { analyst: (rca.analyst ?? '').trim(), method: rca.method, assignedGroup: (rca.assignedGroup ?? '').trim() || undefined })
        : step === 'rootCause' ? await itil.problems.rootCause(id, { rootCause: (rc.rootCause ?? '').trim(), workaround: (rc.workaround ?? '').trim() || undefined, documentKnownError: rc.documentKnownError, severity: rc.severity })
        : step === 'resolve' ? await itil.problems.resolve(id, resolution.trim() || undefined)
        : await itil.problems.close(id)
      setProblem(next)
      setStep(null)
      onChanged?.()
    } catch (e) {
      setError(errorText(e, 'Could not update the problem'))
    } finally {
      setBusy(false)
    }
  }

  const addNote = async () => {
    if (!note.trim()) return
    setBusy(true)
    try {
      await itil.notes.add('problems', id, note.trim())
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
            <h2 className="text-base font-semibold text-gray-900">{problem ? `${problem.problemNumber} · ${problem.title}` : 'Problem'}</h2>
            {problem && <div className="mt-1 flex gap-2"><ProblemStatusBadge status={problem.status} /><span className="text-xs text-gray-500">{problem.priority}</span></div>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X /></Button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3 text-sm">
          {error && <div className="rounded border border-red-200 bg-red-50 p-2 text-red-700">{error}</div>}
          {!problem && !error && <p className="flex items-center gap-2 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
          {problem && (
            <>
              <p className="whitespace-pre-wrap text-gray-800">{problem.description}</p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {[
                  ['Category', problem.category],
                  ['Impact / urgency', `${problem.impact} / ${problem.urgency}`],
                  ['Affected service', problem.affectedService],
                  ['Analyst', [problem.assignedTo, problem.assignedGroup].filter(Boolean).join(' · ')],
                  ['Logged', `${fmtDate(problem.loggedAt)}${problem.loggedBy ? ` by ${problem.loggedBy}` : ''}`],
                  ['Investigation started', fmtDate(problem.investigationStarted)],
                  ['Resolved', fmtDate(problem.resolvedAt)],
                  ['Related incidents', (problem.relatedIncidents ?? []).join(', ') || String(problem.incidentCount ?? 0)],
                  ...(problem.details?.estimatedResolutionTime ? [['Estimated time to resolve', String(problem.details.estimatedResolutionTime)]] : []),
                ].map(([k, v]) => (
                  <div key={k}><div className="text-xs text-gray-500">{k}</div><div className="font-medium">{v || '—'}</div></div>
                ))}
              </div>
              {problem.details?.symptoms && <div><div className="text-xs font-medium text-gray-500">Symptoms</div><p className="whitespace-pre-wrap">{String(problem.details.symptoms)}</p></div>}
              {problem.rootCause && <div><div className="text-xs font-medium text-gray-500">Root cause</div><p className="whitespace-pre-wrap">{problem.rootCause}</p></div>}
              {problem.workaround && <div><div className="text-xs font-medium text-gray-500">Workaround</div><p className="whitespace-pre-wrap">{problem.workaround}</p></div>}

              {stepsFor(problem.status).length > 0 && (
                <div className="rounded-lg border bg-gray-50 p-3 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {stepsFor(problem.status).map(s => (
                      <button key={s} onClick={() => { setStep(s); setError(null) }} className={`rounded-lg px-3 py-1.5 font-medium ${step === s ? 'bg-blue-600 text-white' : 'border bg-white hover:bg-gray-100'}`}>
                        {STEP_LABEL[s]}
                      </button>
                    ))}
                  </div>
                  {step === 'rca' && (
                    <div className="grid grid-cols-3 gap-2">
                      <input className={field} placeholder="Analyst" value={rca.analyst} onChange={e => setRca({ ...rca, analyst: e.target.value })} />
                      <select className={field} value={rca.method} onChange={e => setRca({ ...rca, method: e.target.value })}>
                        {RCA_METHODS.map(m => <option key={m}>{m}</option>)}
                      </select>
                      <input className={field} placeholder="Team (optional)" value={rca.assignedGroup} onChange={e => setRca({ ...rca, assignedGroup: e.target.value })} />
                    </div>
                  )}
                  {step === 'rootCause' && (
                    <div className="space-y-2">
                      <textarea className={field} rows={3} placeholder="Root cause" value={rc.rootCause} onChange={e => setRc({ ...rc, rootCause: e.target.value })} />
                      <textarea className={field} rows={2} placeholder="Workaround (optional)" value={rc.workaround} onChange={e => setRc({ ...rc, workaround: e.target.value })} />
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2"><input type="checkbox" checked={rc.documentKnownError} onChange={e => setRc({ ...rc, documentKnownError: e.target.checked })} /> Document as a known error</label>
                        {rc.documentKnownError && (
                          <ListSelect list="severity" className="h-8 rounded border border-gray-300 px-2 text-sm" value={rc.severity} onChange={e => setRc({ ...rc, severity: e.target.value })} />
                        )}
                      </div>
                    </div>
                  )}
                  {step === 'resolve' && (
                    <textarea className={field} rows={2} placeholder="How it was fixed (optional)" value={resolution} onChange={e => setResolution(e.target.value)} />
                  )}
                  {step && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={run} disabled={busy}>
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Confirm
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setStep(null)}>Back</Button>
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
                  {(problem.notes ?? []).map(n => (
                    <li key={n.id} className="border-l-2 border-blue-400 pl-3">
                      <div className="text-gray-800">{n.content}</div>
                      <div className="text-xs text-gray-500">{n.author ?? 'system'} · {fmtDate(n.createdAt)}</div>
                    </li>
                  ))}
                  {(problem.notes ?? []).length === 0 && <li className="text-gray-500">No notes yet.</li>}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
