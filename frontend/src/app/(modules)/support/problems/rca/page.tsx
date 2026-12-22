'use client'

import { useCallback, useEffect, useState } from 'react'
import { Search, Plus, FileText, CheckCircle, AlertTriangle, Clock, Eye, Loader2, X } from 'lucide-react'
import { itil, fmtDate, type ProblemRecord } from '@/services/support-itil.service'
import { ProblemDetailModal, ProblemStatusBadge } from '@/components/support/problems/ProblemWidgets'

const RCA_STATUSES = ['investigating', 'known_error', 'resolved', 'closed']

export default function RootCauseAnalysis() {
  const [problems, setProblems] = useState<ProblemRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [openStep, setOpenStep] = useState<'rca' | undefined>()
  const [picking, setPicking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setProblems(await itil.problems.list())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load problems')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const analyses = problems.filter(p => RCA_STATUSES.includes(p.status) || p.investigationStarted)
  const waiting = problems.filter(p => p.status === 'logged' || p.status === 'assigned')
  const durations = analyses
    .filter(p => p.investigationStarted && p.rootCause && p.resolvedAt)
    .map(p => (new Date(p.resolvedAt!).getTime() - new Date(p.investigationStarted!).getTime()) / 86_400_000)

  const stats = [
    { label: 'Analyses', value: analyses.length, icon: FileText, tone: 'text-purple-600' },
    { label: 'In Progress', value: analyses.filter(p => p.status === 'investigating').length, icon: Search, tone: 'text-blue-600' },
    { label: 'Root Cause Found', value: analyses.filter(p => !!p.rootCause).length, icon: CheckCircle, tone: 'text-green-600' },
    { label: 'Awaiting RCA', value: waiting.length, icon: AlertTriangle, tone: 'text-orange-600' },
    { label: 'Avg Duration', value: durations.length ? `${(durations.reduce((s, d) => s + d, 0) / (durations.length || 1)).toFixed(1)} d` : '—', icon: Clock, tone: 'text-gray-600' },
  ]

  const q = searchQuery.toLowerCase()
  const shown = analyses.filter(p =>
    (!q || [p.title, p.problemNumber, p.rootCause].some(v => (v ?? '').toLowerCase().includes(q))) &&
    (statusFilter === 'all' || p.status === statusFilter),
  )

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Root Cause Analysis</h1>
          <p className="text-gray-600 mt-1">Investigations into problem root causes, workarounds and fixes</p>
        </div>
        <button onClick={() => setPicking(true)} className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg hover:from-purple-700 hover:to-indigo-700">
          <Plus className="h-4 w-4 inline mr-2" />
          Start New RCA
        </button>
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
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search analyses…" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
          <option value="all">All statuses</option>
          <option value="investigating">In progress</option>
          <option value="known_error">Known error</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      <div className="space-y-2">
        {loading && problems.length === 0 && <p className="flex items-center justify-center gap-2 p-10 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</p>}
        {!loading && shown.length === 0 && (
          <p className="rounded-lg border bg-white p-10 text-center text-gray-500">{analyses.length ? 'No analysis matches your filters.' : 'No root cause analysis has been started yet.'}</p>
        )}
        {shown.map(p => (
          <div key={p.id} className="rounded-lg border bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <span className="font-mono text-xs text-gray-500">{p.problemNumber}</span>
                  <ProblemStatusBadge status={p.status} />
                  <span className="text-xs text-gray-500">{p.priority}</span>
                </div>
                <h3 className="font-semibold text-gray-900">{p.title}</h3>
                <div className="mt-1 flex flex-wrap gap-4 text-xs text-gray-500">
                  <span>Analyst: {p.assignedTo || '—'}</span>
                  <span>Started {fmtDate(p.investigationStarted)}</span>
                  {p.resolvedAt && <span>Resolved {fmtDate(p.resolvedAt)}</span>}
                </div>
                {p.rootCause
                  ? <p className="mt-2 rounded bg-green-50 p-2 text-sm text-green-900"><strong>Root cause:</strong> {p.rootCause}</p>
                  : <p className="mt-2 text-sm text-gray-500">Root cause not identified yet.</p>}
              </div>
              <button onClick={() => { setOpenStep(undefined); setOpenId(p.id) }} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50">
                <Eye className="h-4 w-4" /> Open
              </button>
            </div>
          </div>
        ))}
      </div>

      {picking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-3">
              <h2 className="text-lg font-semibold">Start a root cause analysis</h2>
              <button onClick={() => setPicking(false)} className="rounded p-1 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5 text-gray-500" /></button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3">
              {waiting.length === 0 && <p className="p-4 text-sm text-gray-500">Every logged problem already has an analysis. Log a new problem first.</p>}
              {waiting.map(p => (
                <button
                  key={p.id}
                  onClick={() => { setPicking(false); setOpenStep('rca'); setOpenId(p.id) }}
                  className="block w-full rounded-lg p-3 text-left hover:bg-gray-50"
                >
                  <div className="font-mono text-xs text-gray-500">{p.problemNumber} · {p.priority}</div>
                  <div className="font-medium text-gray-900">{p.title}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {openId && <ProblemDetailModal id={openId} initialStep={openStep} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}
