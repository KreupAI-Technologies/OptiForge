'use client';

import { dateText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { csvDownload, feedbackApi, NpsData } from '@/services/after-sales-feedback.service';
import { customerBody, CustomerPicker, PickedCustomer } from './CustomerPicker';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const TONE = { promoter: 'bg-green-100 text-green-700', passive: 'bg-yellow-100 text-yellow-800', detractor: 'bg-red-100 text-red-700' };

function NewResponse({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [who, setWho] = useState<PickedCustomer>({ customerId: '', customerName: '' });
  const [score, setScore] = useState('');
  const [comment, setComment] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [region, setRegion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (score === '') throw new Error('Pick the score');
      await feedbackApi.createNps({
        ...customerBody(who),
        score: Number(score),
        comment: comment.trim() || undefined,
        serviceType: serviceType || undefined,
        region: region.trim() || undefined,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Record an NPS response" onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error}>
      <CustomerPicker value={who} onChange={setWho} />
      <div>
        <p className="text-sm mb-1">How likely are they to recommend us? (0–10)</p>
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: 11 }, (_, i) => String(i)).map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => setScore(n)}
              className={`w-9 h-9 rounded border text-sm ${score === n ? 'bg-emerald-600 text-white' : 'hover:bg-gray-100'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Service
          <select className={input} value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
            <option value="">Not specified</option>
            {['AMC', 'Service Call', 'Installation', 'Spare Parts'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Region
          <input className={input} value={region} onChange={(e) => setRegion(e.target.value)} />
        </label>
      </div>
      <label className="text-sm block">
        Comment
        <textarea className={input} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
    </Shell>
  );
}

/** Net Promoter Score from recorded customer responses. */
export function NpsBoard() {
  const [data, setData] = useState<NpsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await feedbackApi.nps());
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const s = data?.summary;
  const shown = (data?.responses ?? []).filter(
    (r) =>
      (!category || r.category === category) &&
      (!search || [r.customerName, r.comment, r.region].some((v) => v?.toLowerCase().includes(search.toLowerCase()))),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Net Promoter Score</h1>
          <p className="text-sm text-gray-600">Share of promoters (9–10) minus share of detractors (0–6)</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              csvDownload(
                'nps',
                ['Reference', 'Customer', 'Score', 'Category', 'Service', 'Region', 'Comment', 'Date'],
                shown.map((r) => [r.reference, r.customerName, r.score, r.category, r.serviceType, r.region, r.comment, r.date]),
              )
            }
            disabled={!shown.length}
            className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setCreating(true)} className="px-3 py-2 text-sm rounded-lg bg-emerald-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> Record response
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['NPS', s?.nps ?? '—', s?.nps == null ? '' : s.nps >= 30 ? 'text-green-600' : s.nps >= 0 ? 'text-amber-600' : 'text-red-600'],
          ['Responses', s?.responses ?? 0, ''],
          ['Promoters', s?.promoters ?? 0, 'text-green-600'],
          ['Passives', s?.passives ?? 0, 'text-amber-600'],
          ['Detractors', s?.detractors ?? 0, 'text-red-600'],
        ].map(([k, v, tone]) => (
          <button
            key={String(k)}
            onClick={() => setCategory(k === 'Promoters' ? 'promoter' : k === 'Passives' ? 'passive' : k === 'Detractors' ? 'detractor' : '')}
            className="bg-white border rounded-lg p-3 text-left"
          >
            <p className="text-xs text-gray-500">{k}</p>
            <p className={`text-2xl font-semibold ${tone}`}>{v}</p>
          </button>
        ))}
      </div>
      <div className="bg-white border rounded-lg">
        <div className="p-3 border-b flex gap-2 items-center">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Customer, comment, region…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-64" />
          </div>
          {category && (
            <button onClick={() => setCategory('')} className="text-xs text-blue-600">
              Showing {category}s only · show all
            </button>
          )}
        </div>
        {data && !shown.length && <p className="p-6 text-center text-sm text-gray-500">No responses yet.</p>}
        <ul className="divide-y">
          {shown.map((r) => (
            <li key={r.id} className="p-3 flex justify-between gap-2">
              <div>
                <p className="font-medium">{r.customerName}</p>
                {r.comment && <p className="text-sm text-gray-700">{r.comment}</p>}
                <p className="text-xs text-gray-500">
                  {r.reference} · {dateText(r.date)}
                  {r.serviceType ? ` · ${r.serviceType}` : ''}
                  {r.region ? ` · ${r.region}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold">{r.score}</p>
                <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${TONE[r.category]}`}>{r.category}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {creating && (
        <NewResponse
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
