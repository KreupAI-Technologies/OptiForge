'use client';

import { dateText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { Award, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { Attachment, AttachmentsService } from '@/services/attachments.service';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

const CATEGORIES = [
  { key: 'identity', label: 'Identity documents', icon: FileText, tone: 'blue' },
  { key: 'certifications', label: 'Certifications', icon: Award, tone: 'green' },
  { key: 'hr-forms', label: 'HR forms and letters', icon: FileText, tone: 'purple' },
] as const;
type Category = (typeof CATEGORIES)[number]['key'];

const entityType = (c: Category) => `hr-employee-${c}`;
const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** An employee's document vault, stored as attachments on the employee by category. */
export default function EmployeeDocuments({ employeeId }: { employeeId: string }) {
  const [docs, setDocs] = useState<Record<Category, Attachment[]>>({ identity: [], certifications: [], 'hr-forms': [] });
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [uploadTo, setUploadTo] = useState<Category>('identity');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const lists = await Promise.all(CATEGORIES.map((c) => AttachmentsService.list(entityType(c.key), employeeId)));
    setDocs(Object.fromEntries(CATEGORIES.map((c, i) => [c.key, lists[i]])) as Record<Category, Attachment[]>);
  }, [employeeId]);

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Failed to load documents'));
  }, [load]);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of files) await AttachmentsService.upload(f, entityType(uploadTo), employeeId);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: Attachment) => {
    if (!confirm(`Delete ${a.fileName}?`)) return;
    setBusy(true);
    try {
      await AttachmentsService.remove(a.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const shown = CATEGORIES.filter((c) => filter === 'all' || filter === c.key);
  const total = CATEGORIES.reduce((n, c) => n + docs[c.key].length, 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-2">
        {CATEGORIES.map((c) => (
          <button key={c.key} onClick={() => setFilter(c.key)}
            className={`p-3 rounded-lg border-2 text-left ${filter === c.key ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200'}`}>
            <c.icon className="w-5 h-5 text-gray-600 mb-1" />
            <div className="font-semibold text-gray-900 text-sm">{c.label}</div>
            <div className="text-xs text-gray-600">{docs[c.key].length} files</div>
          </button>
        ))}
        <button onClick={() => setFilter('all')}
          className={`p-3 rounded-lg border-2 text-left ${filter === 'all' ? 'border-orange-500 ring-2 ring-orange-200' : 'border-gray-200'}`}>
          <FileText className="w-5 h-5 text-gray-600 mb-1" />
          <div className="font-semibold text-gray-900 text-sm">All documents</div>
          <div className="text-xs text-gray-600">{total} files</div>
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {shown.map((c) => (
        <div key={c.key} className="border border-gray-200 rounded-lg p-3">
          <div className="font-bold text-gray-900 mb-2">{c.label}</div>
          {!docs[c.key].length && <p className="text-sm text-gray-500">No files yet.</p>}
          <div className="space-y-2">
            {docs[c.key].map((a) => (
              <div key={a.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div>
                  <div className="font-semibold text-gray-900">{a.fileName}</div>
                  <div className="text-xs text-gray-600">Uploaded {dateText(a.createdAt, 'en-IN')} · {size(a.size)}{a.uploadedBy ? ` · ${a.uploadedBy}` : ''}</div>
                </div>
                <div className="flex gap-2">
                  <a href={`${API_URL}/attachments/${a.id}/download`} target="_blank" rel="noreferrer"
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium">View</a>
                  <button onClick={() => remove(a)} disabled={busy} aria-label={`Delete ${a.fileName}`}
                    className="px-3 py-2 border border-red-300 text-red-600 rounded-lg text-sm disabled:opacity-50"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(Array.from(e.dataTransfer.files ?? []));
        }}
        className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center hover:border-blue-400"
      >
        <div className="flex items-center justify-center gap-2 mb-2">
          <span className="text-sm text-gray-700">Upload to</span>
          <select className="border rounded px-2 py-1 text-sm" value={uploadTo} onChange={(e) => setUploadTo(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg cursor-pointer">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Choose files
          <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" className="hidden"
            onChange={(e) => { upload(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
        </label>
        <div className="text-xs text-gray-500 mt-2">or drop files here · PDF, JPG, PNG, DOC, DOCX</div>
      </div>
    </div>
  );
}
