'use client'

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useMemo, useState } from 'react'
import { GitBranch, GitCommit, Rocket, RotateCcw, Plus, RefreshCw, Clock, User } from 'lucide-react'
import { Shell } from '@/components/sales/DialogShell'
import {
  apiError,
  workflowLogicService,
  type WorkflowVersion,
} from '@/services/workflow-logic.service'

export type { WorkflowVersion, ChangelogEntry } from '@/services/workflow-logic.service'

const statusColor: Record<WorkflowVersion['status'], string> = {
  draft: 'bg-yellow-100 text-yellow-700',
  deployed: 'bg-green-100 text-green-700',
  superseded: 'bg-gray-100 text-gray-600',
  rolled_back: 'bg-red-100 text-red-700',
}
const changeColor = { added: 'text-green-700', modified: 'text-blue-700', removed: 'text-red-700' } as const

/** Versions of a workflow definition: snapshot a draft, deploy it, or roll back to an earlier one. */
export default function VersionControl() {
  const [definitions, setDefinitions] = useState<Array<{ id: string; name: string; version: number; status: string }>>([])
  const [definitionId, setDefinitionId] = useState('')
  const [versions, setVersions] = useState<WorkflowVersion[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [description, setDescription] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'deploy' | 'rollback'; v: WorkflowVersion } | null>(null)

  useEffect(() => {
    workflowLogicService
      .definitions()
      .then((d) => {
        setDefinitions(d)
        if (d.length) setDefinitionId((cur) => cur || d[0].id)
      })
      .catch((e) => setError(apiError(e)))
  }, [])

  const load = useCallback(async () => {
    if (!definitionId) return
    try {
      const v = await workflowLogicService.versions(definitionId)
      setVersions(v)
      setSelected((cur) => (cur && v.some((x) => x.id === cur) ? cur : v[0]?.id ?? null))
      setError(null)
    } catch (e) {
      setError(apiError(e))
    }
  }, [definitionId])
  useEffect(() => { load() }, [load])

  const current = versions.find((v) => v.id === selected) ?? null
  const live = useMemo(() => versions.find((v) => v.status === 'deployed') ?? null, [versions])
  const hasDraft = versions.some((v) => v.status === 'draft')

  const create = async () => {
    if (!description.trim()) return setFormError('Describe what changed')
    setBusy('create')
    try {
      const v = await workflowLogicService.createVersion(definitionId, description.trim())
      setCreating(false)
      setNotice(`v${v.version} saved as a draft`)
      await load()
      setSelected(v.id)
    } catch (e) {
      setFormError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  const act = async () => {
    if (!confirm) return
    setBusy('act')
    try {
      const v = confirm.kind === 'deploy' ? await workflowLogicService.deploy(confirm.v.id) : await workflowLogicService.rollback(confirm.v.id)
      setNotice(confirm.kind === 'deploy' ? `v${v.version} deployed` : `Rolled back to v${v.version}`)
      setConfirm(null)
      await load()
    } catch (e) {
      setFormError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2"><GitBranch className="h-5 w-5 text-blue-600" />Version Control</h2>
          <p className="text-sm text-gray-500">Snapshot a workflow definition, deploy it, or roll back</p>
        </div>
        <div className="flex gap-2 items-center">
          <select className="border rounded-lg px-3 py-2 text-sm" value={definitionId} onChange={(e) => setDefinitionId(e.target.value)}>
            {definitions.length === 0 && <option value="">No workflow definitions</option>}
            {definitions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button onClick={load} disabled={!definitionId} className="px-3 py-2 border rounded-lg text-sm flex items-center gap-1 disabled:opacity-50"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button
            onClick={() => { setFormError(null); setDescription(''); setCreating(true) }}
            disabled={!definitionId || hasDraft}
            title={hasDraft ? 'Deploy the open draft first' : undefined}
            className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm flex items-center gap-1 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />New Version
          </button>
        </div>
      </div>
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>}
      {notice && <div className="p-3 bg-green-50 border border-green-200 rounded text-sm text-green-700">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg divide-y">
          <div className="px-3 py-2 text-sm font-semibold text-gray-700">
            History {live ? <span className="font-normal text-gray-500">· live v{live.version}</span> : null}
          </div>
          {versions.length === 0 && <p className="p-4 text-sm text-gray-500">No versions yet. Create one to snapshot the current definition.</p>}
          {versions.map((v) => (
            <button key={v.id} onClick={() => setSelected(v.id)} className={`w-full text-left px-3 py-2 hover:bg-gray-50 ${selected === v.id ? 'bg-blue-50' : ''}`}>
              <div className="flex items-center gap-2">
                <GitCommit className="h-4 w-4 text-gray-500" />
                <span className="font-semibold">v{v.version}</span>
                <span className={`px-2 py-0.5 text-xs rounded ${statusColor[v.status]}`}>{(v.status ?? '').replace('_', ' ')}</span>
              </div>
              <p className="text-xs text-gray-600 mt-1 truncate">{v.changeDescription}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 bg-white border rounded-lg p-4">
          {!current ? (
            <p className="text-sm text-gray-500">Select a version.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold">{current.snapshot.name} · v{current.version}</h3>
                  <p className="text-sm text-gray-600">{current.changeDescription}</p>
                  <p className="text-xs text-gray-500 mt-1 flex items-center gap-3 flex-wrap">
                    <span className="flex items-center gap-1"><User className="h-3 w-3" />{current.createdBy ?? 'system'}</span>
                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{dateTimeText(current.createdAt)}</span>
                    {current.deployedAt && <span>deployed {dateTimeText(current.deployedAt)} by {current.deployedBy ?? 'system'}</span>}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {current.status === 'draft' && (
                    <button onClick={() => { setFormError(null); setConfirm({ kind: 'deploy', v: current }) }} className="px-3 py-1.5 text-sm bg-green-600 text-white rounded flex items-center gap-1">
                      <Rocket className="h-4 w-4" />Deploy
                    </button>
                  )}
                  {(current.status === 'superseded' || current.status === 'rolled_back') && (
                    <button onClick={() => { setFormError(null); setConfirm({ kind: 'rollback', v: current }) }} className="px-3 py-1.5 text-sm border rounded flex items-center gap-1">
                      <RotateCcw className="h-4 w-4" />Roll back to this
                    </button>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-1">Changelog</h4>
                {(current.changelog ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">First snapshot.</p>
                ) : (
                  <ul className="space-y-1">
                    {(current.changelog ?? []).map((c, i) => (
                      <li key={i} className="text-sm flex gap-2">
                        <span className={`font-medium w-20 ${changeColor[c.type]}`}>{c.type}</span>
                        <span className="text-gray-700">{c.component}: {c.description}</span>
                        {c.impact === 'breaking' && <span className="px-1.5 text-xs rounded bg-red-100 text-red-700">breaking</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-1">Steps ({current.snapshot.steps?.length ?? 0})</h4>
                <ol className="list-decimal list-inside text-sm text-gray-700 space-y-0.5">
                  {(current.snapshot.steps ?? []).map((s) => <li key={s.id}>{s.name}</li>)}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>

      {creating && (
        <Shell title="New version" subtitle="Snapshots the definition as it is now" onClose={() => setCreating(false)} onSubmit={create} submitLabel="Create draft" busy={busy === 'create'} error={formError}>
          <textarea className="w-full border rounded px-2 py-1.5 text-sm" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What changed and why" />
        </Shell>
      )}

      {confirm && (
        <Shell
          title={confirm.kind === 'deploy' ? `Deploy v${confirm.v.version}?` : `Roll back to v${confirm.v.version}?`}
          onClose={() => setConfirm(null)}
          onSubmit={act}
          submitLabel={confirm.kind === 'deploy' ? 'Deploy' : 'Roll back'}
          busy={busy === 'act'}
          error={formError}
        >
          <p className="text-sm text-gray-600">
            {confirm.kind === 'deploy'
              ? `v${confirm.v.version} becomes the live version${live ? `; v${live.version} is superseded` : ''}.`
              : `The definition is restored to v${confirm.v.version}. Refused while executions of this workflow are still running.`}
          </p>
        </Shell>
      )}
    </div>
  )
}
