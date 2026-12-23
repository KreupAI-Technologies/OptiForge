'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react'
import { Download, Loader2, X } from 'lucide-react'
import {
  supportAnalytics,
  daysAgo,
  isoDay,
  REPORT_DATASETS,
  type ReportTable,
  type ReportTemplateRecord,
} from '@/services/support-analytics.service'

const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm'
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

function Shell({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" role="dialog" aria-modal="true">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-lg bg-white">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X /></Button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-3 py-2">{footer}</div>}
      </div>
    </div>
  )
}

/** Shows a template's report for a date range, with CSV download. */
export function ViewReportModal({ template, onClose, onGenerated }: { template: ReportTemplateRecord; onClose: () => void; onGenerated: () => void }) {
  const [from, setFrom] = useState(daysAgo(29))
  const [to, setTo] = useState(isoDay(new Date()))
  const [table, setTable] = useState<ReportTable | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setTable(await supportAnalytics.templates.preview(template.id, { from, to }))
    } catch (e) {
      setError(errorText(e, 'Could not build the report'))
    } finally {
      setLoading(false)
    }
  }, [template.id, from, to])

  useEffect(() => { load() }, [load])

  const downloadCsv = async () => {
    setDownloading(true)
    setError(null)
    try {
      await supportAnalytics.templates.generate(template, { from, to })
      onGenerated()
    } catch (e) {
      setError(errorText(e, 'Could not generate the report'))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Shell
      title={template.name}
      onClose={onClose}
      footer={<>
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button onClick={downloadCsv} disabled={downloading || !table}>
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download CSV
        </Button>
      </>}
    >
      <div className="mb-3 flex items-center gap-2 text-sm">
        <input type="date" className="h-8 rounded border border-gray-300 px-2 text-sm" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} />
        <span className="text-gray-500">to</span>
        <input type="date" className="h-8 rounded border border-gray-300 px-2 text-sm" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} />
      </div>
      {error && <div className="mb-2 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>}
      {loading && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Building the report…</p>}
      {!loading && table && (
        (table.rows ?? []).length === 0 ? <p className="text-sm text-gray-500">No data in this range.</p> : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead className="text-gray-600">
                <tr>{(table.columns ?? []).map(c => <th key={c.key}>{c.header}</th>)}</tr>
              </thead>
              <tbody>
                {(table.rows ?? []).map((r, i) => (
                  <tr key={i}>{(table.columns ?? []).map(c => <td key={c.key}>{r[c.key] ?? '—'}</td>)}</tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )
      )}
    </Shell>
  )
}

const CATEGORIES = ['Operations', 'Performance', 'Compliance', 'Customer', 'Executive']
const FREQUENCIES = ['On-Demand', 'Daily', 'Weekly', 'Monthly']

/** Creates a report template or edits one's settings. */
export function TemplateSettingsModal({ template, onClose, onSaved }: { template: ReportTemplateRecord | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: template?.name ?? '',
    description: template?.description ?? '',
    category: template?.category ?? 'Operations',
    frequency: template?.frequency ?? 'On-Demand',
    dataset: template?.meta?.dataset ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (!form.name.trim()) { setError('Give the template a name.'); return }
    setSaving(true)
    setError(null)
    const body: Partial<ReportTemplateRecord> = {
      name: (form.name ?? '').trim(),
      description: (form.description ?? '').trim() || null,
      category: form.category,
      frequency: form.frequency,
      format: ['CSV'],
      meta: { ...(template?.meta ?? {}), ...(form.dataset ? { dataset: form.dataset } : {}) },
    }
    if (!form.dataset && body.meta) delete body.meta.dataset
    try {
      if (template) await supportAnalytics.templates.update(template.id, body)
      else await supportAnalytics.templates.create(body)
      onSaved()
    } catch (e) {
      setError(errorText(e, 'Could not save the template'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Shell
      title={template ? `Settings: ${template.name}` : 'Save Report Template'}
      onClose={onClose}
      footer={<>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
        </Button>
      </>}
    >
      <div className="space-y-3">
        {error && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>}
        <input className={field} placeholder="Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        <textarea className={field} rows={2} placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
        <div className="grid grid-cols-3 gap-2">
          <select className={field} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
          <select className={field} value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })}>{FREQUENCIES.map(c => <option key={c}>{c}</option>)}</select>
          <select className={field} value={form.dataset} onChange={e => setForm({ ...form, dataset: e.target.value })}>
            <option value="">Data: default for the category</option>
            {REPORT_DATASETS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <p className="text-xs text-gray-500">Reports are built from ticket data for the date range you pick and download as CSV.</p>
      </div>
    </Shell>
  )
}
