'use client';

import { dateText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, Search, Star } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { csvDownload, feedbackApi, Rating } from '@/services/after-sales-feedback.service';
import { afterSalesRequests, ServiceRequest } from '@/services/after-sales-requests.service';
import { customerBody, CustomerPicker, PickedCustomer } from './CustomerPicker';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex" aria-label={`${n} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-4 w-4 ${i <= n ? 'text-yellow-500 fill-yellow-400' : 'text-gray-300'}`} />
      ))}
    </span>
  );
}

function NewRating({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [mode, setMode] = useState<'request' | 'customer'>('request');
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [requestId, setRequestId] = useState('');
  const [who, setWho] = useState<PickedCustomer>({ customerId: '', customerName: '' });
  const [score, setScore] = useState('5');
  const [comment, setComment] = useState('');
  const [technician, setTechnician] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    afterSalesRequests.list({ status: 'resolved,closed' }).then(setRequests).catch(() => setRequests([]));
  }, []);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'request' && !requestId) throw new Error('Pick the service request');
      await feedbackApi.createRating({
        ...(mode === 'request' ? { serviceRequestId: requestId } : customerBody(who)),
        score: Number(score),
        comment: comment.trim() || undefined,
        technician: technician.trim() || undefined,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Record a rating" onClose={onClose} onSubmit={submit} submitLabel="Save rating" busy={busy} error={error}>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="radio" checked={mode === 'request'} onChange={() => setMode('request')} /> For a service request
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" checked={mode === 'customer'} onChange={() => setMode('customer')} /> General
        </label>
      </div>
      {mode === 'request' ? (
        <label className="text-sm block">
          Service request
          <select className={input} value={requestId} onChange={(e) => setRequestId(e.target.value)}>
            <option value="">Pick a resolved or closed request</option>
            {requests.map((r) => (
              <option key={r.id} value={r.id}>
                {r.requestNumber}: {r.customerName} · {r.subject}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <CustomerPicker value={who} onChange={setWho} />
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Rating
          <select className={input} value={score} onChange={(e) => setScore(e.target.value)}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Technician {mode === 'request' ? '(from the request if blank)' : ''}
          <input className={input} value={technician} onChange={(e) => setTechnician(e.target.value)} />
        </label>
      </div>
      <label className="text-sm block">
        Comment
        <textarea className={input} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
    </Shell>
  );
}

/** Service ratings: recorded here and given when service requests closed. */
export function RatingsBoard() {
  const [rows, setRows] = useState<Rating[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [min, setMin] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await feedbackApi.ratings());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = rows.filter(
    (r) =>
      (!min || r.score === Number(min)) &&
      (!search || [r.customerName, r.technician, r.reference, r.comment].some((v) => v?.toLowerCase().includes(search.toLowerCase()))),
  );
  const dist = useMemo(() => [5, 4, 3, 2, 1].map((n) => ({ n, count: rows.filter((r) => r.score === n).length })), [rows]);
  const avg = rows.length ? Math.round((rows.reduce((s, r) => s + (Number(r.score) || 0), 0) / (rows.length || 1)) * 10) / 10 : null;
  const byTech = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const r of rows) if (r.technician) m.set(r.technician, [...(m.get(r.technician) ?? []), r.score]);
    return [...m.entries()]
      .map(([t, xs]) => ({ t, n: xs.length, avg: Math.round((xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) * 10) / 10 }))
      .sort((a, b) => b.avg - a.avg);
  }, [rows]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Service Ratings</h1>
          <p className="text-sm text-gray-600">How customers rated our service visits</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              csvDownload(
                'service-ratings',
                ['Reference', 'Customer', 'Score', 'Technician', 'Service', 'Comment', 'Date'],
                shown.map((r) => [r.reference, r.customerName, r.score, r.technician, r.serviceType, r.comment, r.date]),
              )
            }
            disabled={!shown.length}
            className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setCreating(true)} className="px-3 py-2 text-sm rounded-lg bg-emerald-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> Record rating
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg p-4">
          <p className="text-xs text-gray-500">Average rating</p>
          <p className="text-3xl font-semibold">{avg ?? '—'}</p>
          <p className="text-xs text-gray-500">{rows.length} rating(s)</p>
        </div>
        <div className="bg-white border rounded-lg p-4 space-y-1">
          {dist.map((d) => (
            <button key={d.n} onClick={() => setMin(min === String(d.n) ? '' : String(d.n))} className={`w-full flex items-center gap-2 text-sm ${min === String(d.n) ? 'font-semibold' : ''}`}>
              <span className="w-6">{d.n}★</span>
              <span className="flex-1 h-2 bg-gray-200 rounded">
                <span className="block h-2 bg-yellow-400 rounded" style={{ width: `${rows.length ? (d.count / rows.length) * 100 : 0}%` }} />
              </span>
              <span className="w-8 text-right">{d.count}</span>
            </button>
          ))}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <p className="text-xs text-gray-500 mb-1">By technician</p>
          {!byTech.length && <p className="text-sm text-gray-500">No technician ratings yet.</p>}
          {byTech.slice(0, 5).map((t) => (
            <p key={t.t} className="text-sm flex justify-between">
              <span>{t.t}</span>
              <span>
                {t.avg} ({t.n})
              </span>
            </p>
          ))}
        </div>
      </div>
      <div className="bg-white border rounded-lg">
        <div className="p-3 border-b relative">
          <Search className="h-4 w-4 absolute left-5 top-5 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Customer, technician, comment…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-72" />
        </div>
        {error && <p className="px-3 pt-2 text-sm text-red-600">{error}</p>}
        {!loading && !shown.length && <p className="p-6 text-center text-sm text-gray-500">No ratings yet.</p>}
        <ul className="divide-y">
          {shown.map((r) => (
            <li key={r.id} className="p-3 flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-medium">
                  {r.customerName} <Stars n={r.score} />
                </p>
                {r.comment && <p className="text-sm text-gray-700">{r.comment}</p>}
                <p className="text-xs text-gray-500">
                  {r.serviceRequestId ? (
                    <Link href={`/after-sales-service/service-requests/view/${r.serviceRequestId}`} className="text-blue-600 hover:underline">
                      {r.serviceRequestNumber}
                    </Link>
                  ) : (
                    r.reference
                  )}
                  {r.technician ? ` · ${r.technician}` : ''}
                  {r.serviceType ? ` · ${(r.serviceType ?? '').replace(/_/g, ' ')}` : ''} · {dateText(r.date)}
                  {r.source === 'service_request' ? ' · given at closure' : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {creating && (
        <NewRating
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            load();
          }}
        />
      )}
    </div>
  );
}
