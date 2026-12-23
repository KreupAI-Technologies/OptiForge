'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { MessageSquare, Mail, Phone, Globe, Users, Clock, Loader2, RefreshCw, Monitor, UserPlus } from 'lucide-react'
import { supportDesk, OPEN_STATUSES, humanise, type AgentStats, type Ticket } from '@/services/support-desk.service'
import { supportAutomation, conditionText, type AssignmentRuleRecord } from '@/services/support-automation.service'

const CHANNEL_ICON: Record<string, typeof Mail> = {
  email: Mail,
  chat: MessageSquare,
  phone: Phone,
  social: Globe,
  web: Monitor,
  portal: Monitor,
  walk_in: UserPlus,
}

const minutesSince = (iso: string) => Math.max(0, (Date.now() - new Date(iso).getTime()) / 60_000)
const fmtWait = (m: number) => (m < 60 ? `${Math.round(m)}m` : m < 1440 ? `${(m / 60).toFixed(1)}h` : `${(m / 1440).toFixed(1)}d`)

/**
 * Ticket intake by channel, the unassigned queue and the assignment rules
 * that route tickets (a rule with a Channel condition routes that channel).
 */
export default function OmnichannelRouting() {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [agents, setAgents] = useState<AgentStats[]>([])
  const [rules, setRules] = useState<AssignmentRuleRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [t, a, r] = await Promise.all([supportDesk.list(), supportDesk.agentStats(), supportAutomation.assignmentRules.list()])
      setTickets(t)
      setAgents(a)
      setRules([...r].sort((x, y) => x.priority - y.priority))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load routing data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const toggle = async (rule: AssignmentRuleRecord) => {
    setBusyId(rule.id)
    setError(null)
    try {
      await supportAutomation.assignmentRules.update(rule.id, { active: !rule.active })
      setRules(rs => rs.map(r => (r.id === rule.id ? { ...r, active: !r.active } : r)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the rule')
    } finally {
      setBusyId(null)
    }
  }

  const open = tickets.filter(t => OPEN_STATUSES.includes(t.status))
  const queue = open.filter(t => !t.assignedAgentId)
  const waits = queue.map(t => minutesSince(t.createdAt))
  const today = new Date().toDateString()
  const channels = Array.from(new Set(tickets.map(t => t.channel || 'web'))).sort()
  const responded = tickets.filter(t => t.firstResponseAt)
  const withinTarget = responded.filter(t => !t.firstResponseBreached).length

  const channelStats = channels.map(ch => {
    const all = tickets.filter(t => (t.channel || 'web') === ch)
    const firsts = all.filter(t => t.firstResponseAt).map(t => (new Date(t.firstResponseAt!).getTime() - new Date(t.createdAt).getTime()) / 60_000)
    const rated = all.filter(t => t.csatScore != null)
    return {
      channel: ch,
      open: all.filter(t => OPEN_STATUSES.includes(t.status)).length,
      today: all.filter(t => new Date(t.createdAt).toDateString() === today).length,
      avgFirstResponse: firsts.length ? firsts.reduce((s, m) => s + m, 0) / (firsts.length || 1) : null,
      csat: rated.length ? rated.reduce((s, t) => s + (t.csatScore ?? 0), 0) / (rated.length || 1) : null,
    }
  })

  const channelOf = (rule: AssignmentRuleRecord) =>
    (rule.conditions ?? []).filter(c => c.field === 'Channel').map(c => c.value).join(', ') || 'All channels'

  const metrics = [
    { label: 'In Queue', value: queue.length, icon: Clock, color: 'text-orange-600' },
    { label: 'Avg Wait (queue)', value: waits.length ? fmtWait(waits.reduce((s, m) => s + m, 0) / (waits.length || 1)) : '—', icon: Clock, color: 'text-blue-600' },
    { label: 'Longest Wait', value: waits.length ? fmtWait(Math.max(...waits)) : '—', icon: Clock, color: 'text-red-600' },
    { label: 'First Response in SLA', value: responded.length ? `${percentOf(withinTarget, responded.length)}%` : '—', icon: Users, color: 'text-purple-600' },
    { label: 'Agents Available', value: `${agents.filter(a => a.status === 'Available').length}/${agents.length}`, icon: Users, color: 'text-green-600' },
  ]

  return (
    <div className="space-y-3">
      <div className="bg-white p-3 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
            Omnichannel Routing
          </h2>
          <p className="text-gray-600 mt-1">Ticket intake by channel and the rules that assign them</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {loading && tickets.length === 0 ? (
        <div className="p-3 flex items-center justify-center gap-2 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            {metrics.map(m => {
              const Icon = m.icon
              return (
                <div key={m.label} className="bg-white border border-gray-200 rounded-lg p-3">
                  <Icon className={`h-8 w-8 mb-3 ${m.color}`} />
                  <div className="text-xl font-semibold text-gray-900 mb-1">{m.value}</div>
                  <div className="text-sm text-gray-600">{m.label}</div>
                </div>
              )
            })}
          </div>

          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <div className="p-3 bg-white border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">Channels</h3>
              <p className="text-sm text-gray-600 mt-1">From the last 500 tickets</p>
            </div>
            {channelStats.length === 0 && <p className="p-3 text-sm text-gray-500">No tickets yet.</p>}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 p-3">
              {channelStats.map(c => {
                const Icon = CHANNEL_ICON[c.channel] ?? MessageSquare
                return (
                  <div key={c.channel} className="border-2 border-gray-200 rounded-lg overflow-hidden">
                    <div className="p-3 flex items-center gap-3 bg-white border-b border-gray-200 text-gray-900">
                      <div className="flex-shrink-0 text-gray-400"><Icon className="h-4 w-4" /></div>
                      <div>
                        <h4 className="font-semibold text-gray-900 text-sm">{humanise(c.channel)}</h4>
                        <p className="text-gray-600 text-sm">{c.today} tickets today</p>
                      </div>
                    </div>
                    <div className="p-3 grid grid-cols-3 gap-2">
                      <div><div className="text-sm text-gray-600 mb-1">Open</div><div className="text-xl font-semibold text-gray-900">{c.open}</div></div>
                      <div><div className="text-sm text-gray-600 mb-1">Avg First Response</div><div className="text-xl font-semibold text-blue-600">{c.avgFirstResponse != null ? fmtWait(c.avgFirstResponse) : '—'}</div></div>
                      <div><div className="text-sm text-gray-600 mb-1">CSAT</div><div className="text-xl font-semibold text-yellow-600">{c.csat != null ? `${Number(c.csat ?? 0).toFixed(1)} ★` : '—'}</div></div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <div className="p-3 bg-white border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Routing Rules</h3>
                <p className="text-sm text-gray-600 mt-1">Assignment rules, in the order they run on new tickets</p>
              </div>
              <Link href="/support/automation/assignment" className={buttonVariants()}>
                Add Rule
              </Link>
            </div>
            {rules.length === 0 ? (
              <p className="p-3 text-sm text-gray-500">No assignment rules yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <DataGrid emptyText={null}>
                  <thead>
                    <tr>
                      {['Rule Name', 'Channel', 'Strategy', 'Priority', 'Criteria', 'Matched', 'Enabled'].map(h => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map(rule => (
                      <tr key={rule.id}>
                        <td className="font-medium text-gray-900">{rule.name}</td>
                        <td className="text-gray-900">{channelOf(rule)}</td>
                        <td><span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded font-medium">{rule.assignmentLogic}</span></td>
                        <td>{rule.priority}</td>
                        <td className="text-gray-900 max-w-xs">
                          {(rule.conditions ?? []).filter(c => c.field !== 'Channel').map(conditionText).join('; ') || '—'}
                        </td>
                        <td>{rule.matchedTickets}</td>
                        <td>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input type="checkbox" checked={rule.active} disabled={busyId === rule.id} onChange={() => toggle(rule)} className="sr-only peer" />
                            <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 peer-checked:bg-green-600"></div>
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
