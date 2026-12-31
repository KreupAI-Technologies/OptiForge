'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { CheckCircle, Plus, Trash2, XCircle, Loader2, X } from 'lucide-react'
import { supportDesk, type Ticket } from '@/services/support-desk.service'
import {
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
  withCurrent,
  type RuleCondition,
  type RuleTestResult,
} from '@/services/support-automation.service'

const input = 'px-3 py-2 border border-gray-300 rounded-lg text-sm'

/** Editable list of field / operator / value conditions. */
export function ConditionEditor({ value, onChange }: { value: RuleCondition[]; onChange: (v: RuleCondition[]) => void }) {
  const set = (i: number, patch: Partial<RuleCondition>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  return (
    <div className="space-y-2">
      {value.map((c, i) => (
        <div key={i} className="flex gap-2">
          <select className={input} value={c.field} onChange={e => set(i, { field: e.target.value })}>
            {withCurrent(CONDITION_FIELDS, c.field).map(f => <option key={f}>{f}</option>)}
          </select>
          <select className={input} value={c.operator} onChange={e => set(i, { operator: e.target.value })}>
            {withCurrent(CONDITION_OPERATORS, c.operator).map(o => <option key={o}>{o}</option>)}
          </select>
          <input className={`${input} flex-1`} value={c.value} onChange={e => set(i, { value: e.target.value })} placeholder="value (comma separated for “in”)" />
          <Button variant="ghost" size="icon" type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="text-red-700" title="Remove">
            <Trash2 />
          </Button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, { field: 'Priority', operator: 'equals', value: '' }])}
        className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
      >
        <Plus className="h-4 w-4" /> Add condition
      </button>
      {value.length === 0 && <p className="text-xs text-gray-500">No conditions: the rule matches every ticket.</p>}
    </div>
  )
}

/** Open tickets to pick from when testing a rule. */
export function TicketPicker({ value, onChange, withResolved = false }: { value: string; onChange: (id: string) => void; /** Also offer resolved tickets, for rules that close them. */ withResolved?: boolean }) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    supportDesk.list({ status: `new,assigned,in_progress,pending${withResolved ? ',resolved' : ''}` })
      .then(setTickets)
      .catch(e => { setError(e instanceof Error ? e.message : 'Could not load tickets'); setTickets([]) })
  }, [withResolved])
  if (tickets === null) return <p className="text-sm text-gray-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading tickets…</p>
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!tickets.length) return <p className="text-sm text-gray-500">There are no tickets to test against.</p>
  return (
    <select className={`${input} w-full`} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{withResolved ? 'Choose a ticket' : 'Choose an open ticket'}</option>
      {tickets.map(t => <option key={t.id} value={t.id}>{t.ticketNumber} · {t.priority} · {t.subject}</option>)}
    </select>
  )
}

/** Result of testing or running a rule against a ticket. */
export function RuleTestResultView({ result }: { result: RuleTestResult }) {
  return (
    <div className="space-y-2 text-sm">
      <div className={`flex items-center gap-2 rounded-lg px-3 py-2 ${result.matched ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
        {result.matched ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
        {result.ticketNumber}: {result.matched ? 'conditions met' : 'conditions not met'}
        {result.applied && ' — actions applied'}
      </div>
      {(result.conditions ?? []).length > 0 && (
        <DataGrid emptyText={null}>
          <thead><tr className="text-gray-500"><th>Condition</th><th>Ticket value</th><th /></tr></thead>
          <tbody>
            {(result.conditions ?? []).map((c, i) => (
              <tr key={i} className="border-t">
                <td>{c.field} {c.operator} <strong>{c.value}</strong></td>
                <td className="text-gray-600">{c.actual || '—'}</td>
                <td>{c.passed ? <CheckCircle className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-red-500" />}</td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      )}
      {result.actions && (result.actions ?? []).length > 0 && (
        <ul className="space-y-1">
          {(result.actions ?? []).map((a, i) => (
            <li key={i} className={`rounded border px-3 py-2 ${a.ok ? 'border-green-200' : 'border-red-200 text-red-700'}`}>
              <strong>{a.description}</strong>{a.message ? ` — ${a.message}` : ''}
            </li>
          ))}
        </ul>
      )}
      {result.reason !== undefined && (
        <p className="text-gray-700">
          {result.agent ? <>Would assign to <strong>{result.agent.name}</strong> ({result.agent.team}). </> : 'No agent picked. '}
          <span className="text-gray-500">{result.reason}</span>
        </p>
      )}
    </div>
  )
}

/** Centred dialog used by the automation pages. */
export function AutomationModal({ title, onClose, children, footer, wide }: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" role="dialog" aria-modal="true">
      <div className={`flex max-h-[90vh] w-full flex-col rounded-lg bg-white ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <Button variant="ghost" size="icon" type="button" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-3 py-2">{footer}</div>}
      </div>
    </div>
  )
}

export const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
