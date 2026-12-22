'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, MessageCircle, Plus, ThumbsUp, Trash2, X } from 'lucide-react';
import {
  HrPerformanceService,
  RECOGNITION_CATEGORIES,
  type RecognitionCategory,
  type RecognitionCommentRow,
  type RecognitionRow,
} from '@/services/hr-performance.service';
import { useEmployees } from '@/components/hr/performance/PerformancePanels';
import { Notice, categoryLabel } from '@/components/hr/performance/FeedbackKit';

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

function GiveDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const employees = useEmployees();
  const [f, setF] = useState({ to: '', category: 'teamwork' as RecognitionCategory, title: '', message: '', visibility: 'public' as 'public' | 'private' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!f.to) return setError('Choose who you are recognising');
    if ((f.title ?? '').trim().length < 2 || (f.message ?? '').trim().length < 5) return setError('Add a title and a message');
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.createRecognition({ toEmployeeId: f.to, category: f.category, title: (f.title ?? '').trim(), message: (f.message ?? '').trim(), visibility: f.visibility });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send the recognition');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b px-5 py-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Give recognition</h2>
            <p className="text-sm text-gray-600">Sent in your name.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">
          {error && <Notice kind="error">{error}</Notice>}
          <label className="block text-sm font-medium text-gray-700">
            Recognise
            <select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className={field}>
              <option value="">Select a colleague…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} {e.department ? `· ${e.department}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            For
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as RecognitionCategory })} className={field}>
              {RECOGNITION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Title
            <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={field} placeholder="e.g. Saved the Friday dispatch" />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Message
            <textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={field} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Visibility
            <select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value as 'public' | 'private' })} className={field}>
              <option value="public">Everyone in the company</option>
              <option value="private">Only the recipient</option>
            </select>
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
            {busy ? 'Sending…' : 'Recognise'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Comments({ id }: { id: string }) {
  const [rows, setRows] = useState<RecognitionCommentRow[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    HrPerformanceService.recognitionComments(id)
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load comments'));
  }, [id]);
  useEffect(() => load(), [load]);
  const post = async () => {
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.addRecognitionComment(id, body.trim());
      setBody('');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to post');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 border-t pt-3">
      {error && <p className="text-xs text-red-600">{error}</p>}
      {rows.map((c) => (
        <p key={c.id} className="text-sm text-gray-800">
          <span className="font-medium">{c.authorName ?? 'Someone'}</span> {c.body}
          <span className="ml-2 text-xs text-gray-400">{String(c.createdAt ?? '').slice(0, 10)}</span>
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void post();
        }}
        className="mt-2 flex gap-2"
      >
        <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment" className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm" />
        <button type="submit" disabled={busy || !body.trim()} className="rounded-lg bg-teal-600 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          Post
        </button>
      </form>
    </div>
  );
}

export default function RecognitionPage() {
  const [rows, setRows] = useState<RecognitionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [giving, setGiving] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [category, setCategory] = useState('all');

  const load = useCallback(() => {
    HrPerformanceService.recognitions()
      .then((r) => {
        setRows(r);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load recognitions'))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(), [load]);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The action failed');
    }
  };

  const shown = rows.filter((r) => category === 'all' || r.category === category);
  const monthStart = new Date().toISOString().slice(0, 7);
  const thisMonth = rows.filter((r) => String(r.createdAt ?? '').startsWith(monthStart)).length;
  const people = new Set(rows.map((r) => r.toEmployeeId ?? r.toEmployeeName)).size;

  return (
    <div className="w-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Award className="h-6 w-6 text-teal-600" />
            Recognition Wall
          </h1>
          <p className="mt-1 text-sm text-gray-600">Recognition is sent in your name. Private recognition is shown only to you and the recipient.</p>
        </div>
        <button onClick={() => setGiving(true)} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          <Plus className="h-4 w-4" /> Give recognition
        </button>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-3">
        {[
          { label: 'Recognitions', value: rows.length },
          { label: 'This month', value: thisMonth },
          { label: 'People recognised', value: people },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="text-sm text-gray-600">{c.label}</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{c.value}</div>
          </div>
        ))}
      </div>
      <div className="mb-3">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Category">
          <option value="all">All categories</option>
          {RECOGNITION_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>
      </div>
      {loading && <Notice kind="info">Loading…</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!loading && !error && rows.length === 0 && <p className="text-sm text-gray-500">No recognition yet. Be the first to recognise a colleague.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {shown.map((r) => (
          <div key={r.id} className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-gray-900">{r.title}</p>
                <p className="text-sm text-gray-600">
                  {r.fromEmployeeName ?? 'Someone'} → <span className="font-medium text-gray-800">{r.toEmployeeName}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-800">{categoryLabel(String(r.category ?? ''))}</span>
                {r.visibility === 'private' && <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">private</span>}
                <div className="mt-1 text-xs text-gray-400">{String(r.createdAt ?? '').slice(0, 10)}</div>
              </div>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">{r.message}</p>
            <div className="mt-3 flex items-center gap-4 text-sm">
              <button
                onClick={() => void run(() => HrPerformanceService.likeRecognition(r.id))}
                aria-pressed={Boolean(r.likedByMe)}
                className={`inline-flex items-center gap-1 ${r.likedByMe ? 'text-teal-700' : 'text-gray-500 hover:text-teal-700'}`}
              >
                <ThumbsUp className="h-4 w-4" /> {r.likes ?? 0}
              </button>
              <button onClick={() => setOpen(open === r.id ? null : r.id)} className="inline-flex items-center gap-1 text-gray-500 hover:text-teal-700">
                <MessageCircle className="h-4 w-4" /> Comments
              </button>
              {r.mine && (
                <button onClick={() => void run(() => HrPerformanceService.removeRecognition(r.id))} className="ml-auto inline-flex items-center gap-1 text-gray-400 hover:text-red-600">
                  <Trash2 className="h-4 w-4" /> Remove
                </button>
              )}
            </div>
            {open === r.id && <Comments id={r.id} />}
          </div>
        ))}
      </div>
      {giving && (
        <GiveDialog
          onClose={() => setGiving(false)}
          onSaved={() => {
            setGiving(false);
            load();
          }}
        />
      )}
    </div>
  );
}
