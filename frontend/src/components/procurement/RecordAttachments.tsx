'use client'

import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useRef, useState } from 'react'
import { FileText, Loader2, Trash2, Upload } from 'lucide-react'
import { Attachment, AttachmentsService } from '@/services/attachments.service'

interface Props {
  /** e.g. 'purchase-requisition', 'purchase-order' */
  entityType: string
  entityId: string
  readOnly?: boolean
  hint?: string
}

/** Files stored against a record through the attachments API: list, upload, download, delete. */
export default function RecordAttachments({ entityType, entityId, readOnly, hint }: Props) {
  const [files, setFiles] = useState<Attachment[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!entityId) return
    try {
      setFiles(await AttachmentsService.list(entityType, entityId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load attachments')
    }
  }, [entityType, entityId])

  useEffect(() => {
    load()
  }, [load])

  const upload = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    setError(null)
    try {
      for (const f of Array.from(list)) {
        await AttachmentsService.upload(f, entityType, entityId)
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const remove = async (id: string) => {
    if (!window.confirm('Delete this attachment?')) return
    setBusy(true)
    try {
      await AttachmentsService.remove(id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {error && <div className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {!readOnly && (
        <div className="rounded-lg border-2 border-dashed border-gray-300 p-3 text-center">
          <Upload className="mx-auto mb-2 h-5 w-5 text-gray-400" />
          <p className="mb-2 text-sm text-gray-600">{hint ?? 'Upload specifications, drawings, or quotes'}</p>
          <input ref={input} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Browse Files
          </Button>
        </div>
      )}
      {files.length > 0 ? (
        <div className="mt-3 space-y-2">
          {files.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded border border-gray-200 bg-gray-50 p-3">
              <a
                href={AttachmentsService.downloadUrl(f.id)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-sm text-blue-700 hover:underline"
              >
                <FileText className="h-4 w-4" />
                {f.fileName}
              </a>
              {!readOnly && (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => remove(f.id)}
                  disabled={busy}
                  className="text-red-700"
                >
                  <Trash2 />
                  Delete
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : (
        readOnly && <p className="text-sm text-gray-500">No attachments.</p>
      )}
    </div>
  )
}
