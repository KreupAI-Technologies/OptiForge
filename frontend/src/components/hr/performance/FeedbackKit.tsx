'use client';

import React, { useState } from 'react';
import { MessageSquare, ThumbsUp, Lightbulb, X } from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  HrPerformanceService,
  type FeedbackCategory,
  type FeedbackItem,
  type FeedbackRequestItem,
  type FeedbackType,
} from '@/services/hr-performance.service';
import { useEmployees } from './PerformancePanels';

export const TYPE_META: Record<FeedbackType, { label: string; tone: string; icon: React.ComponentType<{ className?: string }> }> = {
  praise: { label: 'Praise', tone: 'bg-green-100 text-green-800', icon: ThumbsUp },
  constructive: { label: 'Constructive', tone: 'bg-orange-100 text-orange-800', icon: MessageSquare },
  suggestion: { label: 'Suggestion', tone: 'bg-blue-100 text-blue-800', icon: Lightbulb },
};
export const categoryLabel = (c: string) => c.replace(/_/g, ' ').replace(/^\w/, (x) => x.toUpperCase());
export const REQUEST_TONE: Record<FeedbackRequestItem['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  answered: 'bg-green-100 text-green-800',
  declined: 'bg-gray-100 text-gray-700',
  withdrawn: 'bg-gray-100 text-gray-500',
};

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

export function Notice({ kind, children }: { kind: 'info' | 'error' | 'ok'; children: React.ReactNode }) {
  const tone = kind === 'error' ? 'border-red-200 bg-red-50 text-red-700' : kind === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-blue-200 bg-blue-50 text-blue-700';
  return <div className={`mb-3 rounded-lg border px-4 py-2 text-sm ${tone}`}>{children}</div>;
}

/** Give feedback to a colleague, optionally answering a request from them. */
export function GiveFeedbackForm({ request, onSent, onCancel }: { request?: FeedbackRequestItem | null; onSent: (msg: string) => void; onCancel?: () => void }) {
  const employees = useEmployees();
  const [f, setF] = useState({
    to: request?.requesterId ?? '',
    type: 'praise' as FeedbackType,
    category: (request?.topics[0] ?? 'general') as FeedbackCategory,
    message: '',
    anonymous: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!f.to) return setError('Choose who the feedback is for');
    if ((f.message ?? '').trim().length < 10) return setError('Write at least a sentence (10 characters)');
    setBusy(true);
    setError(null);
    try {
      const sent = await HrPerformanceService.giveFeedback({
        toEmployeeId: f.to,
        type: f.type,
        category: f.category,
        message: (f.message ?? '').trim(),
        anonymous: f.anonymous,
        requestId: request?.id,
      });
      setF({ to: '', type: 'praise', category: 'general', message: '', anonymous: false });
      onSent(`Feedback sent to ${sent.toName ?? 'your colleague'}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send feedback');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      className="space-y-3 rounded-lg border border-gray-200 bg-white p-4"
    >
      {error && <Notice kind="error">{error}</Notice>}
      {request ? (
        <p className="text-sm text-gray-700">
          Answering <span className="font-medium">{request.requesterName}</span>&apos;s request
          {(request.topics ?? []).length ? ` on ${(request.topics ?? []).map(categoryLabel).join(', ')}` : ''}.
          {request.message && <span className="mt-1 block italic text-gray-600">“{request.message}”</span>}
        </p>
      ) : (
        <label className="block text-sm font-medium text-gray-700">
          To
          <select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className={field}>
            <option value="">Select a colleague…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} {e.code ? `(${e.code})` : ''}
                {e.department ? ` · ${e.department}` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TYPE_META) as FeedbackType[]).map((t) => {
          const M = TYPE_META[t];
          return (
            <button
              key={t}
              type="button"
              onClick={() => setF({ ...f, type: t })}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm ${f.type === t ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
            >
              <M.icon className="h-4 w-4" /> {M.label}
            </button>
          );
        })}
      </div>
      <label className="block text-sm font-medium text-gray-700">
        Category
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as FeedbackCategory })} className={field}>
          {FEEDBACK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Feedback
        <textarea rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={field} placeholder="Be specific: what happened, and the effect it had." />
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={f.anonymous} onChange={(e) => setF({ ...f, anonymous: e.target.checked })} />
        Send anonymously (your name is hidden from the recipient)
      </label>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
          {busy ? 'Sending…' : 'Send feedback'}
        </button>
      </div>
    </form>
  );
}

export function FeedbackCard({ f, given }: { f: FeedbackItem; given?: boolean }) {
  const M = TYPE_META[f.type] ?? TYPE_META.praise;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">
            {given ? `To ${f.toName ?? ''}` : f.anonymous ? 'Anonymous colleague' : f.fromName ?? 'Colleague'}
            {!given && !f.anonymous && f.fromRole ? <span className="font-normal text-gray-500"> · {f.fromRole}</span> : null}
          </p>
          <p className="text-xs text-gray-500">
            {f.date}
            {given && f.anonymous ? ' · sent anonymously' : ''}
            {f.requestId ? ' · answered a request' : ''}
          </p>
        </div>
        <div className="flex gap-1">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${M.tone}`}>
            <M.icon className="h-3 w-3" /> {M.label}
          </span>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{categoryLabel(f.category)}</span>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">{f.message}</p>
    </div>
  );
}

/** Ask colleagues for feedback on yourself. */
export function RequestFeedbackDialog({ onClose, onSent }: { onClose: () => void; onSent: (n: number) => void }) {
  const employees = useEmployees();
  const [people, setPeople] = useState<string[]>([]);
  const [topics, setTopics] = useState<FeedbackCategory[]>([]);
  const [message, setMessage] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const send = async () => {
    if (!people.length) return setError('Choose at least one colleague');
    setBusy(true);
    setError(null);
    try {
      const rows = await HrPerformanceService.requestFeedback({ fromEmployeeIds: people, topics, message: message || undefined, dueDate: dueDate || undefined });
      onSent(rows.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send the request');
    } finally {
      setBusy(false);
    }
  };
  const shown = employees.filter((e) => !search || `${e.name} ${e.code ?? ''} ${e.department ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b px-5 py-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Request feedback</h2>
            <p className="text-sm text-gray-600">Each colleague gets the request in their inbox and can answer or decline.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">
          {error && <Notice kind="error">{error}</Notice>}
          <div>
            <div className="text-sm font-medium text-gray-700">Colleagues ({people.length} chosen)</div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className={field} />
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded border border-gray-200 p-2">
              {shown.map((e) => (
                <label key={e.id} className="flex items-center gap-2 text-sm text-gray-800">
                  <input type="checkbox" checked={people.includes(e.id)} onChange={() => setPeople(toggle(people, e.id))} />
                  {e.name} {e.department ? <span className="text-gray-500">· {e.department}</span> : null}
                </label>
              ))}
              {!shown.length && <p className="text-sm text-gray-500">No employees match.</p>}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-gray-700">Topics</div>
            <div className="mt-1 flex flex-wrap gap-2">
              {FEEDBACK_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTopics(toggle(topics, c))}
                  className={`rounded-full border px-3 py-1 text-xs ${topics.includes(c) ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-gray-300 text-gray-700'}`}
                >
                  {categoryLabel(c)}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm font-medium text-gray-700">
            Message
            <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={field} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Answer by
            <input type="date" min={new Date().toISOString().slice(0, 10)} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={field} />
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
            {busy ? 'Sending…' : 'Send request'}
          </button>
        </div>
      </form>
    </div>
  );
}
