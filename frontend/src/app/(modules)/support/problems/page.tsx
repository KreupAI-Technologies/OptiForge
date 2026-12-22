'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Plus, Search, Eye, Clock, FileText, CheckCircle, Loader2, BookOpen } from 'lucide-react'
import { itil, fmtDate, PROBLEM_STATUS_LABEL, type ProblemRecord } from '@/services/support-itil.service'
import { ProblemDetailModal, ProblemStatusBadge } from '@/components/support/problems/ProblemWidgets'

const PRIORITY_TONE: Record<string, string> = {
  P1: 'text-red-600 bg-red-100 border-red-200',
  P2: 'text-orange-600 bg-orange-100 border-orange-200',
  P3: 'text-yellow-600 bg-yellow-100 border-yellow-200',
  P4: 'text-blue-600 bg-blue-100 border-blue-200',
  P5: 'text-gray-600 bg-gray-100 border-gray-200',
}

export default function Problems() {
  const [problems, setProblems] = useState<ProblemRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [openId, setOpenId] = useState<string | null>(null)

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

  const resolvedDays = problems
    .filter(p => p.resolvedAt)
    .map(p => (new Date(p.resolvedAt!).getTime() - new Date(p.loggedAt).getTime()) / 86_400_000)
  const stats = [
    { label: 'Total Problems', value: problems.length, icon: FileText, tone: 'text-blue-600' },
    { label: 'Investigating', value: problems.filter(p => ['logged', 'assigned', 'investigating'].includes(p.status)).length, icon: Search, tone: 'text-purple-600' },
    { label: 'Known Errors', value: problems.filter(p => p.status === 'known_error').length, icon: AlertTriangle, tone: 'text-yellow-600' },
    { label: 'Resolved', value: problems.filter(p => ['resolved', 'closed'].includes(p.status)).length, icon: CheckCircle, tone: 'text-green-600' },
    { label: 'Avg Time to Resolve', value: resolvedDays.length ? `${(resolvedDays.reduce((s, d) => s + d, 0) / (resolvedDays.length || 1)).toFixed(1)} d` : '—', icon: Clock, tone: 'text-gray-600' },
  ]

  const q = searchTerm.toLowerCase()
  const shown = problems.filter(p =>
    (!q || [p.title, p.problemNumber, p.description].some(v => (v ?? '').toLowerCase().includes(q))) &&
    (statusFilter === 'all' || p.status === statusFilter) &&
    (priorityFilter === 'all' || p.priority === priorityFilter),
  )

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Problem Management</h1>
          <p className="text-gray-600 mt-1">Track and resolve recurring issues and their root causes</p>
        </div>
        <div className="flex gap-2">
          <Link href="/support/problems/known-errors" className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2">
            <BookOpen className="h-4 w-4" /> View Known Errors
          </Link>
          <Link href="/support/problems/create" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
            <Plus className="h-4 w-4" /> Create Problem
          </Link>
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
          <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search problems…" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
          <option value="all">All statuses</option>
          {Object.entries(PROBLEM_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
          <option value="all">All priorities</option>
          {['P1', 'P2', 'P3', 'P4', 'P5'].map(p => <option key={p}>{p}</option>)}
        </select>
      </div>

      <div className="space-y-2">
        {loading && problems.length === 0 && <p className="flex items-center justify-center gap-2 p-10 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</p>}
        {!loading && shown.length === 0 && (
          <p className="rounded-lg border bg-white p-10 text-center text-gray-500">{problems.length ? 'No problem matches your filters.' : 'No problems logged yet.'}</p>
        )}
        {shown.map(p => (
          <div key={p.id} className="rounded-lg border bg-white p-4 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <span className="font-mono text-xs text-gray-500">{p.problemNumber}</span>
                  <ProblemStatusBadge status={p.status} />
                  <span className={`rounded border px-2 py-0.5 text-xs font-medium ${PRIORITY_TONE[p.priority] ?? ''}`}>{p.priority}</span>
                </div>
                <h3 className="font-semibold text-gray-900">{p.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-gray-600">{p.description}</p>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-500">
                  <span>Logged {fmtDate(p.loggedAt)}</span>
                  {p.category && <span>{p.category}</span>}
                  <span>{p.incidentCount ?? 0} related incidents</span>
                  {p.assignedTo && <span>Analyst: {p.assignedTo}</span>}
                </div>
                {p.workaround && <p className="mt-2 rounded bg-yellow-50 p-2 text-xs text-yellow-800"><strong>Workaround:</strong> {p.workaround}</p>}
              </div>
              <button onClick={() => setOpenId(p.id)} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50">
                <Eye className="h-4 w-4" /> View
              </button>
            </div>
          </div>
        ))}
      </div>

      {openId && <ProblemDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}
