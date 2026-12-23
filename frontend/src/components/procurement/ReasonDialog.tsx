'use client'

import { Button } from '@/components/ui/button';
import { useState } from 'react'
import { Loader2, X } from 'lucide-react'

interface Props {
  title: string
  label: string
  confirmLabel: string
  /** A reason must be typed before confirming. */
  required?: boolean
  tone?: 'danger' | 'primary'
  onClose: () => void
  /** Throw to keep the dialog open; the message is shown. */
  onConfirm: (text: string) => Promise<void>
}

/** A small modal asking for a reason or message before an action runs. */
export default function ReasonDialog({ title, label, confirmLabel, required, tone = 'danger', onClose, onConfirm }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (required && !text.trim()) {
      setError(`${label} is required`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onConfirm(text.trim())
    } catch (err) {
      const data = (err as { response?: { data?: { message?: unknown } } })?.response?.data
      const msg = Array.isArray(data?.message) ? data!.message.join('; ') : data?.message
      setError(typeof msg === 'string' ? msg : err instanceof Error ? err.message : 'Action failed')
      setBusy(false)
    }
  }

  const btn = tone === 'danger' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <form onSubmit={submit} className="w-full max-w-md rounded-lg bg-white">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} className="text-gray-500 hover:text-gray-700" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-2 px-3 py-2">
          {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">
              {label}
              {required ? ' *' : ''}
            </span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              autoFocus
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t px-3 py-2">
          <Button variant="outline" type="button" onClick={onClose}>
            Back
          </Button>
          <button type="submit" disabled={busy} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-white disabled:opacity-50 ${btn}`}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
