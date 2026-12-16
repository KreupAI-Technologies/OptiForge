'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle, FileText, Plus, Send, XCircle } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { AcceptHandoverModal, RejectHandoverModal } from '@/components/sales/handover/HandoverModals';
import {
  HANDOVER_STATUS_LABEL,
  Handover,
  HandoverDocument,
  salesHandoverService,
} from '@/services/sales-handover.service';

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
const day = (s?: string) => (s ? String(s).slice(0, 10) : '—');
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);

type Dialog =
  | { kind: 'provide'; doc: HandoverDocument }
  | { kind: 'add' }
  | { kind: 'edit' }
  | { kind: 'accept' }
  | { kind: 'reject' };

function HandoverPackage() {
  const id = useSearchParams().get('id') ?? '';
  const [handover, setHandover] = useState<Handover | null>(null);
  const [docs, setDocs] = useState<HandoverDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [h, d] = await Promise.all([salesHandoverService.get(id), salesHandoverService.documents(id)]);
      setHandover(h);
      setDocs(d);
    } catch (e) {
      setError(errText(e, 'Failed to load the handover'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!id) {
    return (
      <div className="p-6 text-sm text-gray-700">
        Open a handover from the <Link href="/sales/handover" className="text-blue-700 underline">handover list</Link> to see its package.
      </div>
    );
  }
  if (loading && !handover) return <div className="p-6 text-sm text-gray-600">Loading handover…</div>;
  if (!handover) return <div className="p-6 text-sm text-red-700">{error ?? 'Handover not found.'}</div>;

  const editable = handover.status === 'Pending' || handover.status === 'Rejected';
  const missingRequired = docs.filter((d) => d.required && d.status === 'Missing');

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (e) {
      setError(errText(e, 'That step failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3">
      <div className="bg-white rounded-lg border border-gray-200 p-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Link href="/sales/handover" className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back to handovers">
            <ArrowLeft className="w-5 h-5 text-gray-700" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-gray-900">{handover.handoverNumber}</h1>
              <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700">{HANDOVER_STATUS_LABEL[handover.status] ?? handover.status}</span>
            </div>
            <p className="text-gray-800">{handover.projectName}</p>
            <p className="text-sm text-gray-600">
              {handover.customer} · Order {handover.orderNumber || '—'}
              {handover.projectNumber ? ` · Project ${handover.projectNumber}` : ''}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Sales: {handover.salesPerson || '—'} · PM: {handover.projectManager || '—'} · Client date: {day(handover.clientRequestDate)}
            </p>
            {handover.notes && <p className="text-sm text-gray-700 mt-1 whitespace-pre-line">{handover.notes}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <>
              <button onClick={() => setDialog({ kind: 'edit' })} className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50">
                Edit details
              </button>
              <button
                disabled={busy || missingRequired.length > 0}
                title={missingRequired.length ? 'Attach the required documents first' : undefined}
                onClick={() => act(() => salesHandoverService.submit(handover.id), 'Submitted to the project team.')}
                className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
              >
                <Send className="w-4 h-4" /> Submit handover
              </button>
            </>
          )}
          {handover.status === 'Submitted' && (
            <>
              <button onClick={() => setDialog({ kind: 'accept' })} className="px-3 py-2 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700">
                Accept and create project
              </button>
              <button onClick={() => setDialog({ kind: 'reject' })} className="px-3 py-2 text-sm rounded-lg border border-red-300 text-red-700 bg-white hover:bg-red-50">
                Send back
              </button>
            </>
          )}
          {handover.status === 'Accepted' && handover.projectId && (
            <Link href={`/project-management/${handover.projectId}/dashboard`} className="px-3 py-2 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700">
              Open project
            </Link>
          )}
        </div>
      </div>

      {handover.status === 'Rejected' && handover.rejectionReason && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Sent back by {handover.rejectedBy} on {day(handover.rejectedAt)}: {handover.rejectionReason}
        </div>
      )}
      {notice && <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900">Document package</h2>
            <p className="text-xs text-gray-500">
              {handover.documentsAttached} attached · {handover.completionPercentage}% of required documents
              {missingRequired.length ? ` · ${missingRequired.length} required still missing` : ''}
            </p>
          </div>
          {editable && (
            <button onClick={() => setDialog({ kind: 'add' })} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 flex items-center gap-1">
              <Plus className="w-4 h-4" /> Add document
            </button>
          )}
        </div>
        <ul className="divide-y">
          {docs.map((d) => (
            <li key={d.id} className="p-3 flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                {d.status === 'Uploaded' ? (
                  <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
                ) : (
                  <XCircle className={`w-5 h-5 mt-0.5 ${d.required ? 'text-red-500' : 'text-gray-400'}`} />
                )}
                <div>
                  <p className="font-medium text-gray-900">
                    {d.name} {!d.required && <span className="text-xs text-gray-500">(optional)</span>}
                  </p>
                  <p className="text-xs text-gray-500">
                    {d.type || 'Other'}
                    {d.status === 'Uploaded' ? ` · by ${d.uploadedBy ?? '—'} on ${day(d.uploadDate)}` : ' · missing'}
                  </p>
                  {d.attachmentId && (
                    <a href={salesHandoverService.fileUrl(d.attachmentId)} className="text-xs text-blue-700 underline inline-flex items-center gap-1">
                      <FileText className="w-3 h-3" /> {d.fileName || 'Download file'}
                    </a>
                  )}
                  {d.content && <p className="text-sm text-gray-700 mt-1 whitespace-pre-line">{d.content}</p>}
                </div>
              </div>
              {editable && (
                <div className="flex gap-1">
                  <button onClick={() => setDialog({ kind: 'provide', doc: d })} className="px-2.5 py-1 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700">
                    {d.status === 'Uploaded' ? 'Replace' : 'Attach'}
                  </button>
                  {(d.status === 'Uploaded' || !d.required) && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(
                          () => salesHandoverService.clearDocument(handover.id, d.id),
                          d.status === 'Uploaded' ? `${d.name} cleared.` : `${d.name} removed.`,
                        )
                      }
                      className="px-2.5 py-1 text-xs rounded-lg bg-gray-100 text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {d.status === 'Uploaded' ? 'Clear' : 'Remove'}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {dialog?.kind === 'provide' && (
        <ProvideModal
          handoverId={handover.id}
          doc={dialog.doc}
          onClose={() => setDialog(null)}
          onDone={(name) => {
            setDialog(null);
            setNotice(`${name} attached.`);
            load();
          }}
        />
      )}
      {dialog?.kind === 'add' && (
        <AddDocumentModal
          handoverId={handover.id}
          onClose={() => setDialog(null)}
          onDone={(name) => {
            setDialog(null);
            setNotice(`${name} added to the package.`);
            load();
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
        <EditModal
          handover={handover}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setNotice('Details saved.');
            load();
          }}
        />
      )}
      {dialog?.kind === 'accept' && (
        <AcceptHandoverModal
          handover={handover}
          onClose={() => setDialog(null)}
          onDone={(h) => {
            setDialog(null);
            setNotice(`Accepted; project ${h.projectNumber} created.`);
            load();
          }}
        />
      )}
      {dialog?.kind === 'reject' && (
        <RejectHandoverModal
          handover={handover}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setNotice('Sent back to sales.');
            load();
          }}
        />
      )}
    </div>
  );
}

function ProvideModal({
  handoverId,
  doc,
  onClose,
  onDone,
}: {
  handoverId: string;
  doc: HandoverDocument;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [content, setContent] = useState(doc.content ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!file && !content.trim() && !doc.attachmentId) return setError('Choose a file or write a note');
    setBusy(true);
    setError(null);
    try {
      await salesHandoverService.provideDocument(handoverId, doc.id, { file, content: content.trim() || undefined });
      onDone(doc.name);
    } catch (e) {
      setError(errText(e, 'Failed to attach the document'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={`Attach: ${doc.name}`} subtitle={doc.type} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error}>
      <div className="space-y-3">
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">File</span>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
          {doc.fileName && !file && <span className="block text-xs text-gray-500 mt-1">Current file: {doc.fileName}</span>}
        </label>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Note</span>
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="What the document covers, its revision, or where the original is kept"
            className={input}
          />
        </label>
      </div>
    </Shell>
  );
}

function AddDocumentModal({ handoverId, onClose, onDone }: { handoverId: string; onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('Technical');
  const [required, setRequired] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) return setError('Name the document');
    setBusy(true);
    setError(null);
    try {
      await salesHandoverService.addDocument(handoverId, { name: name.trim(), type, required });
      onDone(name.trim());
    } catch (e) {
      setError(errText(e, 'Failed to add the document'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="Add document" onClose={onClose} onSubmit={submit} submitLabel="Add" busy={busy} error={error}>
      <div className="space-y-3">
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Name *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </label>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Type</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className={input}>
            {['Commercial', 'Technical', 'Site', 'Quality', 'Other'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
          Required before the handover can be submitted
        </label>
      </div>
    </Shell>
  );
}

function EditModal({ handover, onClose, onDone }: { handover: Handover; onClose: () => void; onDone: () => void }) {
  const [projectName, setProjectName] = useState(handover.projectName);
  const [projectManager, setProjectManager] = useState(handover.projectManager ?? '');
  const [clientRequestDate, setClientRequestDate] = useState(handover.clientRequestDate?.slice(0, 10) ?? '');
  const [notes, setNotes] = useState(handover.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await salesHandoverService.update(handover.id, { projectName, projectManager, clientRequestDate, notes });
      onDone();
    } catch (e) {
      setError(errText(e, 'Failed to save'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="Edit handover" subtitle={handover.handoverNumber} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error}>
      <div className="space-y-3">
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Project name</span>
          <input value={projectName} onChange={(e) => setProjectName(e.target.value)} className={input} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Proposed project manager</span>
            <input value={projectManager} onChange={(e) => setProjectManager(e.target.value)} className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Client&apos;s requested date</span>
            <input type="date" value={clientRequestDate} onChange={(e) => setClientRequestDate(e.target.value)} className={input} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Notes for the project team</span>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
        </label>
      </div>
    </Shell>
  );
}

export default function HandoverPackagePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-600">Loading handover…</div>}>
      <HandoverPackage />
    </Suspense>
  );
}
