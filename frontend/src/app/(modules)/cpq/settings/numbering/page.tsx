'use client'

import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { Copy, Save } from 'lucide-react';
import { cpqSettingsService, NumberedDocument, NumberingScheme } from '@/services/cpq/cpq-settings.service'
import { apiError, errorText } from '@/services/cpq/http'
import { Notice, NoticeState } from '@/components/cpq/CpqUi'

const DOCS: { key: NumberedDocument; label: string; legacy: string; fallback: string }[] = [
  { key: 'quote', label: 'Quotes', legacy: 'quoteNumberPrefix', fallback: 'QT' },
  { key: 'proposal', label: 'Proposals', legacy: 'proposalNumberPrefix', fallback: 'PR' },
  { key: 'contract', label: 'Contracts', legacy: 'contractNumberPrefix', fallback: 'CT' },
]

const scheme = (prefix: string): NumberingScheme => ({ prefix, separator: '-', yearFormat: 'YYYY', includeMonth: false, sequenceLength: 5 })

/** Mirrors the server's numberFormat (backend services/cpq-numbering.ts). */
function sample(s: NumberingScheme, now = new Date()) {
  const parts = [s.prefix || '?']
  if (s.yearFormat) parts.push(s.yearFormat === 'YY' ? String(now.getFullYear()).slice(-2) : String(now.getFullYear()))
  if (s.includeMonth) parts.push(String(now.getMonth() + 1).padStart(2, '0'))
  return parts.join(s.separator) + s.separator + '1'.padStart(Math.max(1, s.sequenceLength), '0')
}

/**
 * Numbering for quotes, proposals and contracts. Saved in the company's CPQ
 * settings; the server builds every new number from it, and a year or month
 * in the number starts a fresh counter.
 */
export default function CPQSettingsNumberingPage() {
  const [schemes, setSchemes] = useState<Record<NumberedDocument, NumberingScheme> | null>(null)
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<NoticeState>(null)

  useEffect(() => {
    cpqSettingsService
      .getSettings()
      .then((s) => {
        const next = Object.fromEntries(
          DOCS.map((d) => [d.key, s.numberingSchemes?.[d.key] ?? scheme(String((s as unknown as Record<string, unknown>)[d.legacy] || d.fallback))]),
        ) as Record<NumberedDocument, NumberingScheme>
        setSchemes(next)
        setSaved(JSON.stringify(next))
      })
      .catch((err) => setNotice({ kind: 'error', text: errorText(apiError(err, 'Could not load the CPQ settings')) }))
  }, [])

  const update = (doc: NumberedDocument, patch: Partial<NumberingScheme>) =>
    setSchemes((s) => (s ? { ...s, [doc]: { ...s[doc], ...patch } } : s))

  const dirty = schemes !== null && JSON.stringify(schemes) !== saved

  const save = async () => {
    if (!schemes) return
    setBusy(true)
    try {
      const res = await cpqSettingsService.updateSettings({ numberingSchemes: schemes })
      const next = (res.numberingSchemes ?? schemes) as Record<NumberedDocument, NumberingScheme>
      setSchemes(next)
      setSaved(JSON.stringify(next))
      setNotice({ kind: 'ok', text: 'Numbering saved; new documents use it from now on' })
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(apiError(err, 'Could not save the numbering')) })
    } finally {
      setBusy(false)
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice({ kind: 'ok', text: `Copied ${text}` })
    } catch {
      setNotice({ kind: 'error', text: 'The browser did not allow copying' })
    }
  }

  return (
    <div className="p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Numbering Configuration</h2>
          <p className="mt-1 text-sm text-gray-600">How new quote, proposal and contract numbers are built</p>
        </div>
        <Button
          type="button"
          onClick={save}
          disabled={!dirty || busy}
        >
          <Save /> {busy ? 'Saving…' : 'Save Changes'}
        </Button>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />

      {!schemes && !notice && <p className="text-sm text-gray-500">Loading…</p>}
      {schemes &&
        DOCS.map((d) => {
          const s = schemes[d.key]
          const example = sample(s)
          return (
            <div key={d.key} className="mb-3 rounded-lg border border-gray-200 bg-white p-3">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
                 {d.label}
              </h3>
              <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-5">
                <label className="text-sm font-medium text-gray-700">
                  Prefix
                  <input
                    value={s.prefix}
                    maxLength={8}
                    onChange={(e) => update(d.key, { prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                    className="h-8 mt-1 w-full font-mono rounded border border-gray-300 px-2 text-sm"
                  />
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Separator
                  <select
                    value={s.separator}
                    onChange={(e) => update(d.key, { separator: e.target.value as NumberingScheme['separator'] })}
                    className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="-">Dash (-)</option>
                    <option value="/">Slash (/)</option>
                    <option value=".">Dot (.)</option>
                    <option value="">None</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Year
                  <select
                    value={s.yearFormat}
                    onChange={(e) =>
                      update(d.key, {
                        yearFormat: e.target.value as NumberingScheme['yearFormat'],
                        ...(e.target.value ? {} : { includeMonth: false }),
                      })
                    }
                    className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="YYYY">YYYY (restarts yearly)</option>
                    <option value="YY">YY (restarts yearly)</option>
                    <option value="">No year (never restarts)</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Counter digits
                  <input
                    type="number"
                    min={3}
                    max={8}
                    value={s.sequenceLength}
                    onChange={(e) => update(d.key, { sequenceLength: Number(e.target.value) || 3 })}
                    className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </label>
                <label className="flex items-end gap-2 pb-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={s.includeMonth}
                    disabled={!s.yearFormat}
                    onChange={(e) => update(d.key, { includeMonth: e.target.checked })}
                  />
                  Include month (restarts monthly)
                </label>
              </div>
              <div className="flex items-center justify-between rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div>
                  <p className="text-xs font-medium text-gray-600">Next number looks like</p>
                  <p className="font-mono text-xl font-semibold text-gray-900">{example}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label={`Copy ${d.label} sample`}
                  onClick={() => copy(example)}
                >
                  <Copy />
                </Button>
              </div>
            </div>
          )
        })}
      <p className="text-xs text-gray-500">
        Numbers are taken from a per-company counter, so two users never get the same number. Existing documents keep their
        numbers.
      </p>
    </div>
  )
}
