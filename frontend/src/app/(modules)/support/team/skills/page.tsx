'use client'

import { useCallback, useEffect, useState } from 'react'
import { Award, AlertCircle, CheckCircle, Star, Users, Search, Plus, Eye, BarChart3, Loader2, Trash2, X, Edit2, GraduationCap } from 'lucide-react'
import {
  teamSkills,
  qualifiedAgents,
  GAP_PRIORITIES,
  SKILL_LEVELS,
  type AgentSkill,
  type SkillMatrixRow,
  type SkillRequirement,
  type TrainingPlan,
} from '@/services/support-team-skills.service'

const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm'
const errorText = (e: unknown, f: string) => (e instanceof Error ? e.message : f)

const levelTone = (level: string) => ({
  Expert: 'bg-purple-100 text-purple-700',
  Advanced: 'bg-blue-100 text-blue-700',
  Intermediate: 'bg-green-100 text-green-700',
}[level] ?? 'bg-gray-100 text-gray-700')

const priorityTone = (p: string) => ({ High: 'bg-red-100 text-red-700', Medium: 'bg-yellow-100 text-yellow-700', Low: 'bg-green-100 text-green-700' }[p] ?? 'bg-gray-100 text-gray-700')

const statusTone = (s: string) => ({
  Planned: 'bg-gray-100 text-gray-700',
  'In Progress': 'bg-blue-100 text-blue-700',
  Completed: 'bg-green-100 text-green-700',
  Cancelled: 'bg-red-100 text-red-600',
}[s] ?? 'bg-gray-100')

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5 text-gray-500" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">{footer}</div>
      </div>
    </div>
  )
}

type Editing = { agentId: string; skills: AgentSkill[] }
type Planning = { skill: string; category: string; agentIds: string[]; targetLevel: string; dueDate: string; notes: string }
type ReqForm = { id: string | null; skill: string; category: string; requiredAgents: string; minimumLevel: string; priority: string }

export default function TeamSkills() {
  const [matrix, setMatrix] = useState<SkillMatrixRow[]>([])
  const [requirements, setRequirements] = useState<SkillRequirement[]>([])
  const [plans, setPlans] = useState<TrainingPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedAgent, setSelectedAgent] = useState<SkillMatrixRow | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [planning, setPlanning] = useState<Planning | null>(null)
  const [reqForm, setReqForm] = useState<ReqForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [m, r, p] = await Promise.all([teamSkills.matrix(), teamSkills.requirements.list(), teamSkills.training.list()])
      setMatrix(m)
      setRequirements(r)
      setPlans(p)
    } catch (e) {
      setError(errorText(e, 'Could not load the skills matrix'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const gaps = requirements.map(r => {
    const current = qualifiedAgents(matrix, r).length
    return { ...r, current, gap: Math.max(0, r.requiredAgents - current) }
  })
  const categories = ['All', ...Array.from(new Set(matrix.flatMap(a => (a.skills ?? []).map(s => s.category)))).sort()]
  const q = searchTerm.toLowerCase()
  const shown = matrix.filter(a =>
    (!q || (a.agentName ?? '').toLowerCase().includes(q) || (a.team ?? '').toLowerCase().includes(q) || (a.skills ?? []).some(s => (s.skillName ?? '').toLowerCase().includes(q))) &&
    (selectedCategory === 'All' || (a.skills ?? []).some(s => s.category === selectedCategory)),
  )
  const totalSkills = matrix.reduce((n, a) => n + (Number(a.totalSkills) || 0), 0)
  const stats = [
    { label: 'Skills Recorded', value: totalSkills, icon: Award, tone: 'text-blue-600' },
    { label: 'Expert Level', value: matrix.reduce((n, a) => n + (Number(a.expertLevel) || 0), 0), icon: Star, tone: 'text-purple-600' },
    { label: 'Certifications', value: matrix.reduce((n, a) => n + (Number(a.certifications) || 0), 0), icon: CheckCircle, tone: 'text-green-600' },
    { label: 'Avg per Agent', value: matrix.length ? (totalSkills / matrix.length).toFixed(1) : '—', icon: BarChart3, tone: 'text-orange-600' },
    { label: 'Open High-Priority Gaps', value: gaps.filter(g => g.priority === 'High' && g.gap > 0).length, icon: AlertCircle, tone: 'text-red-600' },
  ]

  const openEditor = (agentId: string) => {
    const row = matrix.find(a => a.agentId === agentId)
    setModalError(null)
    setSelectedAgent(null)
    setEditing({ agentId, skills: (row?.skills ?? []).map(s => ({ ...s, certifications: [...(s.certifications ?? [])] })) })
  }

  const saveSkills = async () => {
    if (!editing) return
    if (!editing.agentId) { setModalError('Choose an agent.'); return }
    if ((editing.skills ?? []).some(s => !s.skillName.trim() || !s.category.trim())) { setModalError('Every skill needs a name and a category.'); return }
    setSaving(true)
    setModalError(null)
    try {
      await teamSkills.setSkills(editing.agentId, editing.skills)
      setEditing(null)
      await load()
    } catch (e) {
      setModalError(errorText(e, 'Could not save the skills'))
    } finally {
      setSaving(false)
    }
  }

  const savePlan = async () => {
    if (!planning) return
    if (!planning.skill.trim()) { setModalError('Name the skill.'); return }
    if (!planning.agentIds.length) { setModalError('Choose at least one agent.'); return }
    setSaving(true)
    setModalError(null)
    try {
      await teamSkills.training.plan({
        agentIds: planning.agentIds,
        skill: (planning.skill ?? '').trim(),
        category: (planning.category ?? '').trim() || undefined,
        targetLevel: planning.targetLevel,
        dueDate: planning.dueDate || undefined,
        notes: (planning.notes ?? '').trim() || undefined,
      })
      setPlanning(null)
      await load()
    } catch (e) {
      setModalError(errorText(e, 'Could not plan the training'))
    } finally {
      setSaving(false)
    }
  }

  const saveRequirement = async () => {
    if (!reqForm) return
    if (!reqForm.skill.trim()) { setModalError('Name the skill.'); return }
    setSaving(true)
    setModalError(null)
    try {
      await teamSkills.requirements.save(reqForm.id, {
        skill: (reqForm.skill ?? '').trim(),
        category: (reqForm.category ?? '').trim() || undefined,
        requiredAgents: Math.max(1, Number(reqForm.requiredAgents) || 1),
        minimumLevel: reqForm.minimumLevel,
        priority: reqForm.priority,
      })
      setReqForm(null)
      await load()
    } catch (e) {
      setModalError(errorText(e, 'Could not save the requirement'))
    } finally {
      setSaving(false)
    }
  }

  const act = async (id: string, fn: () => Promise<unknown>, fallback: string) => {
    setBusyId(id)
    setActionError(null)
    try {
      await fn()
      await load()
    } catch (e) {
      setActionError(errorText(e, fallback))
    } finally {
      setBusyId(null)
    }
  }

  const completePlan = (p: TrainingPlan) => {
    const cert = window.prompt(`Mark ${p.agentName}'s ${p.skill} training complete. Certification earned (optional):`, '')
    if (cert === null) return
    act(p.id, () => teamSkills.training.setStatus(p.id, 'Completed', cert.trim() || undefined), 'Could not complete the training')
  }

  const planFor = (skill: string, category: string, agentIds: string[] = []) => {
    setModalError(null)
    setSelectedAgent(null)
    setPlanning({ skill, category, agentIds, targetLevel: 'Intermediate', dueDate: '', notes: '' })
  }

  const setSkill = (i: number, patch: Partial<AgentSkill>) =>
    editing && setEditing({ ...editing, skills: (editing.skills ?? []).map((s, j) => (j === i ? { ...s, ...patch } : s)) })

  const openPlans = plans.filter(p => p.status === 'Planned' || p.status === 'In Progress')

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Team Skills Matrix</h1>
          <p className="text-gray-600 mt-1">Agent skills, the skills the team needs, and training to close the gaps</p>
        </div>
        <button onClick={() => { setModalError(null); setEditing({ agentId: '', skills: [] }) }} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2">
          <Plus className="h-4 w-4" />
          Add Skill
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span><button onClick={load} className="underline">Retry</button>
        </div>
      )}
      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}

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

      <div className="bg-white rounded-lg shadow-sm border p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xl font-semibold flex items-center gap-2"><AlertCircle className="h-5 w-5 text-red-600" /> Skill Gaps</h2>
          <button onClick={() => { setModalError(null); setReqForm({ id: null, skill: '', category: '', requiredAgents: '1', minimumLevel: 'Intermediate', priority: 'Medium' }) }} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50">
            <Plus className="h-4 w-4" /> Add Requirement
          </button>
        </div>
        {!loading && gaps.length === 0 && <p className="text-sm text-gray-500">No skill requirements yet. Add the skills the team needs to see the gaps.</p>}
        <div className="space-y-3">
          {gaps.map(gap => (
            <div key={gap.id} className="border rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className="font-medium">{gap.skill}</span>
                  {gap.category && <span className="text-sm text-gray-500">{gap.category}</span>}
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${priorityTone(gap.priority)}`}>{gap.priority} Priority</span>
                  <span className="text-xs text-gray-500">min. {gap.minimumLevel}</span>
                </div>
                <div className="flex items-center gap-1">
                  {gap.gap > 0 && (
                    <button
                      onClick={() => planFor(gap.skill, gap.category ?? '', [])}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                    >
                      Plan Training
                    </button>
                  )}
                  <button onClick={() => { setModalError(null); setReqForm({ id: gap.id, skill: gap.skill, category: gap.category ?? '', requiredAgents: String(gap.requiredAgents), minimumLevel: gap.minimumLevel, priority: gap.priority }) }} className="rounded p-1.5 hover:bg-gray-100" title="Edit requirement"><Edit2 className="h-4 w-4 text-gray-600" /></button>
                  <button disabled={busyId === gap.id} onClick={() => window.confirm(`Remove the requirement for ${gap.skill}?`) && act(gap.id, () => teamSkills.requirements.remove(gap.id), 'Could not delete the requirement')} className="rounded p-1.5 hover:bg-red-50 disabled:opacity-50" title="Remove requirement"><Trash2 className="h-4 w-4 text-red-600" /></button>
                </div>
              </div>
              <div className="flex justify-between text-sm mb-1 text-gray-600">
                <span>Qualified: {gap.current} agents</span><span>Required: {gap.requiredAgents} agents</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className={`h-2 rounded-full ${gap.gap ? 'bg-orange-500' : 'bg-green-500'}`} style={{ width: `${Math.min(100, (gap.current / gap.requiredAgents) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {plans.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border p-3">
          <h2 className="text-xl font-semibold mb-2 flex items-center gap-2"><GraduationCap className="h-5 w-5 text-blue-600" /> Training Plans <span className="text-sm font-normal text-gray-500">({openPlans.length} open)</span></h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-1">Agent</th><th>Skill</th><th>Target</th><th>Due</th><th>Status</th><th /></tr></thead>
            <tbody className="divide-y">
              {plans.map(p => (
                <tr key={p.id}>
                  <td className="py-2 font-medium">{p.agentName}</td>
                  <td>{p.skill}{p.category ? <span className="text-gray-500"> · {p.category}</span> : null}</td>
                  <td>{p.targetLevel}</td>
                  <td>{p.dueDate ?? '—'}</td>
                  <td><span className={`rounded px-2 py-0.5 text-xs font-medium ${statusTone(p.status)}`}>{p.status}</span>{p.certification ? <span className="ml-1 text-xs text-gray-500">{p.certification}</span> : null}</td>
                  <td className="text-right">
                    {p.status === 'Planned' && <button disabled={busyId === p.id} onClick={() => act(p.id, () => teamSkills.training.setStatus(p.id, 'In Progress'), 'Could not start the training')} className="mr-1 rounded border px-2 py-1 text-xs hover:bg-gray-50">Start</button>}
                    {(p.status === 'Planned' || p.status === 'In Progress') && (
                      <>
                        <button disabled={busyId === p.id} onClick={() => completePlan(p)} className="mr-1 rounded border border-green-200 px-2 py-1 text-xs text-green-700 hover:bg-green-50">Complete</button>
                        <button disabled={busyId === p.id} onClick={() => window.confirm('Cancel this training?') && act(p.id, () => teamSkills.training.setStatus(p.id, 'Cancelled'), 'Could not cancel the training')} className="rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50">Cancel</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border p-3">
        <div className="flex flex-col md:flex-row gap-2 mb-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search agents or skills…" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3" />
          </div>
          <select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
            {categories.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        {loading && matrix.length === 0 && <p className="flex items-center justify-center gap-2 p-8 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</p>}
        {!loading && matrix.length === 0 && <p className="p-8 text-center text-gray-500">No support agents yet. Add them under Support → Team.</p>}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {shown.map(agent => (
            <div key={agent.agentId} className="border rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-full flex items-center justify-center font-semibold">{agent.avatar}</div>
                  <div>
                    <div className="font-semibold">{agent.agentName}</div>
                    <div className="text-sm text-gray-500 flex items-center gap-1"><Users className="h-3 w-3" /> {agent.team || '—'}</div>
                  </div>
                </div>
                <button onClick={() => setSelectedAgent(agent)} className="flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"><Eye className="h-4 w-4" /> View</button>
              </div>
              <div className="flex flex-wrap gap-1">
                {(agent.skills ?? []).length === 0 && <span className="text-sm text-gray-500">No skills recorded.</span>}
                {(agent.skills ?? []).map(s => <span key={s.skillName} className={`rounded px-2 py-0.5 text-xs font-medium ${levelTone(s.level)}`}>{s.skillName} · {s.level}</span>)}
              </div>
              <div className="mt-2 flex gap-4 text-xs text-gray-500">
                <span>{agent.totalSkills} skills</span><span>{agent.expertLevel} expert</span><span>{agent.certifications} certifications</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedAgent && (
        <Modal
          title={`${selectedAgent.agentName} · ${selectedAgent.team || 'No team'}`}
          onClose={() => setSelectedAgent(null)}
          footer={<>
            <button onClick={() => openEditor(selectedAgent.agentId)} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Update Skills</button>
            <button onClick={() => planFor('', '', [selectedAgent.agentId])} className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50">Plan Training</button>
          </>}
        >
          {(selectedAgent.skills ?? []).length === 0 ? <p className="text-sm text-gray-500">No skills recorded.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-1">Skill</th><th>Category</th><th>Level</th><th>Years</th><th>Certifications</th><th>Updated</th></tr></thead>
              <tbody className="divide-y">
                {(selectedAgent.skills ?? []).map(s => (
                  <tr key={s.skillName}>
                    <td className="py-2 font-medium">{s.skillName}</td><td>{s.category}</td>
                    <td><span className={`rounded px-2 py-0.5 text-xs font-medium ${levelTone(s.level)}`}>{s.level}</span></td>
                    <td>{s.yearsExperience}</td><td>{(s.certifications ?? []).join(', ') || '—'}</td><td>{s.lastUpdated ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {plans.filter(p => p.agentId === selectedAgent.agentId).length > 0 && (
            <div className="mt-4">
              <div className="mb-1 text-xs font-medium text-gray-500">Training</div>
              <ul className="space-y-1 text-sm">
                {plans.filter(p => p.agentId === selectedAgent.agentId).map(p => (
                  <li key={p.id}>{p.skill} → {p.targetLevel} <span className={`ml-1 rounded px-2 py-0.5 text-xs ${statusTone(p.status)}`}>{p.status}</span></li>
                ))}
              </ul>
            </div>
          )}
        </Modal>
      )}

      {editing && (
        <Modal
          title="Skills"
          onClose={() => setEditing(null)}
          footer={<>
            <button onClick={() => setEditing(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button onClick={saveSkills} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Skills</button>
          </>}
        >
          <div className="space-y-3">
            {modalError && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{modalError}</div>}
            <select className={field} value={editing.agentId} onChange={e => openEditor(e.target.value)}>
              <option value="">Choose an agent</option>
              {matrix.map(a => <option key={a.agentId} value={a.agentId}>{a.agentName}{a.team ? ` · ${a.team}` : ''}</option>)}
            </select>
            {editing.agentId && (
              <>
                {(editing.skills ?? []).map((s, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2">
                    <input className={`${field} col-span-3`} placeholder="Skill" value={s.skillName} onChange={e => setSkill(i, { skillName: e.target.value })} />
                    <input className={`${field} col-span-2`} placeholder="Category" value={s.category} onChange={e => setSkill(i, { category: e.target.value })} />
                    <select className={`${field} col-span-2`} value={s.level} onChange={e => setSkill(i, { level: e.target.value })}>{SKILL_LEVELS.map(l => <option key={l}>{l}</option>)}</select>
                    <input className={`${field} col-span-1`} type="number" min={0} max={60} title="Years of experience" value={s.yearsExperience} onChange={e => setSkill(i, { yearsExperience: Math.max(0, Number(e.target.value) || 0) })} />
                    <input className={`${field} col-span-3`} placeholder="Certifications, comma separated" value={(s.certifications ?? []).join(', ')} onChange={e => setSkill(i, { certifications: e.target.value.split(',').map(c => c.trim()).filter(Boolean) })} />
                    <button onClick={() => setEditing({ ...editing, skills: (editing.skills ?? []).filter((_, j) => j !== i) })} className="col-span-1 rounded p-2 text-red-600 hover:bg-red-50" title="Remove"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <button onClick={() => setEditing({ ...editing, skills: [...editing.skills, { skillName: '', category: '', level: 'Intermediate', yearsExperience: 0, certifications: [] }] })} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
                  <Plus className="h-4 w-4" /> Add a skill
                </button>
              </>
            )}
          </div>
        </Modal>
      )}

      {planning && (
        <Modal
          title="Plan Training"
          onClose={() => setPlanning(null)}
          footer={<>
            <button onClick={() => setPlanning(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button onClick={savePlan} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Plan Training</button>
          </>}
        >
          <div className="space-y-3">
            {modalError && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{modalError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <input className={field} placeholder="Skill" value={planning.skill} onChange={e => setPlanning({ ...planning, skill: e.target.value })} />
              <input className={field} placeholder="Category" value={planning.category} onChange={e => setPlanning({ ...planning, category: e.target.value })} />
              <select className={field} value={planning.targetLevel} onChange={e => setPlanning({ ...planning, targetLevel: e.target.value })}>{SKILL_LEVELS.map(l => <option key={l}>{l}</option>)}</select>
              <input className={field} type="date" value={planning.dueDate} onChange={e => setPlanning({ ...planning, dueDate: e.target.value })} />
            </div>
            <textarea className={field} rows={2} placeholder="Course, provider or notes (optional)" value={planning.notes} onChange={e => setPlanning({ ...planning, notes: e.target.value })} />
            <div>
              <div className="mb-1 text-sm font-medium text-gray-700">Agents</div>
              <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto rounded border p-2">
                {matrix.map(a => {
                  const has = (a.skills ?? []).find(s => (s.skillName ?? '').trim().toLowerCase() === (planning.skill ?? '').trim().toLowerCase())
                  return (
                    <label key={a.agentId} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={planning.agentIds.includes(a.agentId)}
                        onChange={e => setPlanning({ ...planning, agentIds: e.target.checked ? [...planning.agentIds, a.agentId] : (planning.agentIds ?? []).filter(id => id !== a.agentId) })}
                      />
                      {a.agentName}{has ? <span className="text-xs text-gray-500"> (now {has.level})</span> : null}
                    </label>
                  )
                })}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {reqForm && (
        <Modal
          title={reqForm.id ? 'Edit Requirement' : 'Add Requirement'}
          onClose={() => setReqForm(null)}
          footer={<>
            <button onClick={() => setReqForm(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button onClick={saveRequirement} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
          </>}
        >
          <div className="space-y-3">
            {modalError && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{modalError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <input className={field} placeholder="Skill" value={reqForm.skill} onChange={e => setReqForm({ ...reqForm, skill: e.target.value })} />
              <input className={field} placeholder="Category" value={reqForm.category} onChange={e => setReqForm({ ...reqForm, category: e.target.value })} />
              <label className="text-sm">Agents needed<input className={field} type="number" min={1} value={reqForm.requiredAgents} onChange={e => setReqForm({ ...reqForm, requiredAgents: e.target.value })} /></label>
              <label className="text-sm">Minimum level<select className={field} value={reqForm.minimumLevel} onChange={e => setReqForm({ ...reqForm, minimumLevel: e.target.value })}>{SKILL_LEVELS.map(l => <option key={l}>{l}</option>)}</select></label>
              <label className="text-sm">Priority<select className={field} value={reqForm.priority} onChange={e => setReqForm({ ...reqForm, priority: e.target.value })}>{GAP_PRIORITIES.map(p => <option key={p}>{p}</option>)}</select></label>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
