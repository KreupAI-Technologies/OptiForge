'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { feedbackApi, Survey } from '@/services/after-sales-feedback.service';
import { customerBody, CustomerPicker, PickedCustomer } from './CustomerPicker';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const STATUS_TONE = { draft: 'bg-gray-100 text-gray-700', active: 'bg-green-100 text-green-700', closed: 'bg-blue-100 text-blue-700' };
const AUDIENCES = ['customer', 'installation', 'service', 'technician'];

function SurveyDialog({ survey, onClose, onSaved }: { survey: Survey | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: survey?.title ?? '',
    description: survey?.description ?? '',
    category: survey?.category ?? 'Service Quality',
    audience: survey?.audience ?? 'customer',
    startDate: survey?.startDate?.slice(0, 10) ?? '',
    endDate: survey?.endDate?.slice(0, 10) ?? '',
  });
  const [questions, setQuestions] = useState<string[]>(survey?.questions?.length ? survey.questions : ['']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = !survey || survey.status === 'draft';
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await feedbackApi.saveSurvey(survey?.id ?? null, {
        title: (f.title ?? '').trim(),
        description: (f.description ?? '').trim() || undefined,
        category: (f.category ?? '').trim() || undefined,
        audience: f.audience,
        ...(draft ? { questions: questions.map((q) => q.trim()).filter(Boolean) } : {}),
        startDate: f.startDate || undefined,
        endDate: f.endDate || undefined,
      } as any);
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={survey ? `Edit ${survey.reference}` : 'New survey'} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error} wide>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm col-span-2">
          Title
          <input className={input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </label>
        <label className="text-sm">
          Audience
          <select className={input} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
            {AUDIENCES.map((a) => (
              <option key={a} value={a}>
                {a[0].toUpperCase() + a.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="text-sm block">
        Description
        <textarea className={input} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Category
          <input className={input} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        </label>
        <label className="text-sm">
          Starts
          <input type="date" className={input} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </label>
        <label className="text-sm">
          Ends
          <input type="date" className={input} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
        </label>
      </div>
      <div>
        <div className="flex justify-between items-center">
          <p className="text-sm">Questions {draft ? '' : '(fixed once the survey is live)'}</p>
          {draft && (
            <button type="button" onClick={() => setQuestions((q) => [...q, ''])} className="text-xs text-blue-600 flex items-center gap-1">
              <Plus className="h-3 w-3" /> Add question
            </button>
          )}
        </div>
        {questions.map((q, i) => (
          <div key={i} className="flex gap-2 mt-1">
            <input
              className={input}
              disabled={!draft}
              value={q}
              placeholder={`Question ${i + 1}`}
              onChange={(e) => setQuestions((qs) => qs.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {draft && questions.length > 1 && (
              <button type="button" aria-label="Remove question" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))} className="text-red-600">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </Shell>
  );
}

function ResponseDialog({ survey, onClose, onSaved }: { survey: Survey; onClose: () => void; onSaved: () => void }) {
  const [who, setWho] = useState<PickedCustomer>({ customerId: '', customerName: '' });
  const [answers, setAnswers] = useState<string[]>((survey.questions ?? []).map(() => ''));
  const [score, setScore] = useState('5');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await feedbackApi.respond(survey.id, { ...customerBody(who), score: Number(score), answers, comment: comment.trim() || undefined });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Record a response" subtitle={survey.title} onClose={onClose} onSubmit={submit} submitLabel="Save response" busy={busy} error={error} wide>
      <CustomerPicker value={who} onChange={setWho} />
      {(survey.questions ?? []).map((q, i) => (
        <label key={i} className="text-sm block">
          {q}
          <input className={input} value={answers[i]} onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      ))}
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Overall satisfaction
          <select className={input} value={score} onChange={(e) => setScore(e.target.value)}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm col-span-2">
          Comment
          <input className={input} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
      </div>
    </Shell>
  );
}

function SurveyDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const [s, setS] = useState<Survey | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    feedbackApi.survey(id).then(setS).catch((e) => setError(e.message));
  }, [id]);
  return (
    <Shell title={s?.title ?? 'Survey'} subtitle={s ? `${s.reference} · ${s.responses} response(s) · average ${s.averageScore ?? '—'}/5` : undefined} onClose={onClose} onSubmit={onClose} submitLabel="Done" busy={false} error={error} wide>
      {s && !s.responseList?.length && <p className="text-sm text-gray-500">No responses yet.</p>}
      <ul className="divide-y max-h-[60vh] overflow-y-auto">
        {s?.responseList?.map((r) => (
          <li key={r.id} className="py-2 text-sm">
            <p className="font-medium">
              {r.customerName} · {r.score}/5 <span className="text-xs text-gray-500">{dateTimeText(r.date)}</span>
            </p>
            <ul className="text-xs text-gray-700">
              {(s.questions ?? []).map((q, i) => (
                <li key={i}>
                  <span className="text-gray-500">{q}</span> {r.answers[i] || '—'}
                </li>
              ))}
            </ul>
            {r.comment && <p className="text-xs">{r.comment}</p>}
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/** Feedback surveys: build, run, record responses and see results. */
export function SurveysBoard() {
  const [rows, setRows] = useState<Survey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Survey | null | 'new'>(null);
  const [responding, setResponding] = useState<Survey | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await feedbackApi.surveys());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (s: Survey, a: 'activate' | 'close') => {
    setError(null);
    try {
      await feedbackApi.surveyAction(s.id, a);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const shown = rows.filter((r) => !status || r.status === status);
  const total = rows.reduce((s, r) => s + (Number(r.responses) || 0), 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Feedback Surveys</h1>
          <p className="text-sm text-gray-600">Build surveys, record responses and see the results</p>
        </div>
        <button onClick={() => setEditing('new')} className="px-3 py-2 text-sm rounded-lg bg-emerald-600 text-white flex items-center gap-1">
          <Plus className="h-4 w-4" /> New survey
        </button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Surveys', rows.length, ''],
          ['Active', rows.filter((r) => r.status === 'active').length, 'active'],
          ['Drafts', rows.filter((r) => r.status === 'draft').length, 'draft'],
          ['Responses', total, ''],
        ].map(([k, v, st]) => (
          <button key={String(k)} onClick={() => setStatus(String(st))} className="bg-white border rounded-lg p-3 text-left">
            <p className="text-xs text-gray-500">{k}</p>
            <p className="text-xl font-semibold">{v}</p>
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!loading && !shown.length && <p className="text-sm text-gray-500">No surveys here.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {shown.map((s) => (
          <div key={s.id} className="bg-white border rounded-lg p-4 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div>
                <p className="font-semibold">{s.title}</p>
                <p className="text-xs text-gray-500">
                  {s.reference} · {s.category} · {s.audience}
                  {s.startDate ? ` · ${s.startDate.slice(0, 10)}` : ''}
                  {s.endDate ? ` to ${s.endDate.slice(0, 10)}` : ''}
                </p>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_TONE[s.status]}`}>{s.status}</span>
            </div>
            {s.description && <p className="text-sm text-gray-600">{s.description}</p>}
            <p className="text-sm">
              {(s.questions ?? []).length} question(s) · {s.responses} response(s) · average {s.averageScore ?? '—'}/5
            </p>
            <div className="flex flex-wrap gap-1">
              {s.status !== 'closed' && (
                <button onClick={() => setEditing(s)} className="px-2 py-1 text-xs rounded border hover:bg-gray-100">
                  Edit
                </button>
              )}
              {s.status === 'draft' && (
                <button onClick={() => act(s, 'activate')} className="px-2 py-1 text-xs rounded border hover:bg-gray-100">
                  Launch
                </button>
              )}
              {s.status === 'active' && (
                <>
                  <button onClick={() => setResponding(s)} className="px-2 py-1 text-xs rounded border hover:bg-gray-100">
                    Record response
                  </button>
                  <button onClick={() => act(s, 'close')} className="px-2 py-1 text-xs rounded border hover:bg-gray-100">
                    Close
                  </button>
                </>
              )}
              <button onClick={() => setViewing(s.id)} className="px-2 py-1 text-xs rounded border hover:bg-gray-100">
                Results
              </button>
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <SurveyDialog
          survey={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {responding && (
        <ResponseDialog
          survey={responding}
          onClose={() => setResponding(null)}
          onSaved={() => {
            setResponding(null);
            load();
          }}
        />
      )}
      {viewing && <SurveyDetail id={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
