'use client';

import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { BidStatus, RFP, RFPStatus } from '@/types/rfp';
import { RFPService } from '@/services/rfp.service';
import BidModal, { BidAction } from './BidModals';

const money = (n?: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);
const day = (s?: string) => (s ? String(s).slice(0, 10) : '—');

export const BID_LABEL: Record<BidStatus, string> = {
  [BidStatus.PREPARING]: 'Ready to submit',
  [BidStatus.SUBMITTED]: 'Submitted, awaiting decision',
  [BidStatus.SHORTLISTED]: 'Shortlisted',
  [BidStatus.WON]: 'Won',
  [BidStatus.LOST]: 'Lost',
  [BidStatus.NO_BID]: 'No bid',
};

const TONE: Record<BidStatus, string> = {
  [BidStatus.PREPARING]: 'bg-gray-100 text-gray-700',
  [BidStatus.SUBMITTED]: 'bg-blue-100 text-blue-800',
  [BidStatus.SHORTLISTED]: 'bg-purple-100 text-purple-800',
  [BidStatus.WON]: 'bg-green-100 text-green-800',
  [BidStatus.LOST]: 'bg-red-100 text-red-800',
  [BidStatus.NO_BID]: 'bg-gray-100 text-gray-600',
};

const bidOf = (r: RFP) => r.bidStatus ?? BidStatus.PREPARING;

/** Days left on a submitted bid's validity, or null. */
function validityLeft(r: RFP): number | null {
  if (!r.proposalSubmittedDate || !r.proposalValidityDays) return null;
  const end = new Date(r.proposalSubmittedDate).getTime() + r.proposalValidityDays * 86_400_000;
  return Math.ceil((end - Date.now()) / 86_400_000);
}

/**
 * Our bids on customer RFPs at one or more outcome stages, with the next
 * step each can take. `includeReady` adds approved responses not yet sent.
 */
export default function BidBoard({
  title,
  subtitle,
  stages,
  includeReady = false,
}: {
  title: string;
  subtitle: string;
  stages: BidStatus[];
  includeReady?: boolean;
}) {
  const [rows, setRows] = useState<RFP[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState<'all' | BidStatus>('all');
  const [dialog, setDialog] = useState<{ rfp: RFP; action: BidAction } | null>(null);
  const key = stages.join(',');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bids, ready] = await Promise.all([
        RFPService.getAllRFPs({ bidStatus: key }),
        includeReady ? RFPService.getAllRFPs({ status: RFPStatus.APPROVED, bidStatus: BidStatus.PREPARING }) : Promise.resolve([]),
      ]);
      setRows([...ready, ...bids]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load bids');
    } finally {
      setLoading(false);
    }
  }, [key, includeReady]);

  useEffect(() => {
    load();
  }, [load]);

  const done = (r: RFP) => {
    const keep = stages.includes(bidOf(r)) || (includeReady && bidOf(r) === BidStatus.PREPARING);
    setRows((list) => (keep ? list.map((x) => (x.id === r.id ? r : x)) : list.filter((x) => x.id !== r.id)));
    setDialog(null);
    setNotice(
      r.bidStatus === BidStatus.WON && r.relatedOrderNumber
        ? `${r.rfpNumber} won; draft order ${r.relatedOrderNumber} raised`
        : `${r.rfpNumber}: ${BID_LABEL[bidOf(r)]}`,
    );
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (stage === 'all' || bidOf(r) === stage) &&
        (!q || [r.rfpNumber, r.title, r.customerName, r.winningCompetitor].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [rows, search, stage]);

  const value = (r: RFP) => (r.bidStatus === BidStatus.WON ? r.awardedValue ?? r.proposalValue : r.proposalValue ?? r.estimatedBudget);
  const decided = rows.filter((r) => r.bidStatus === BidStatus.WON || r.bidStatus === BidStatus.LOST);
  const winRate = decided.length ? percentOf(decided.filter((r) => r.bidStatus === BidStatus.WON).length, decided.length) : null;
  const stageOptions = includeReady ? [BidStatus.PREPARING, ...stages] : stages;

  const exportRows = () =>
    exportToCsv(
      `${title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}`,
      visible.map((r) => ({
        rfp: r.rfpNumber,
        title: r.title,
        customer: r.customerName,
        stage: BID_LABEL[bidOf(r)],
        deadline: day(r.submissionDeadline),
        submitted: day(r.proposalSubmittedDate),
        bidValue: r.proposalValue ?? '',
        awardedValue: r.awardedValue ?? '',
        decided: day(r.decisionDate),
        order: r.relatedOrderNumber ?? '',
        lostReason: r.lostReason ?? '',
        competitor: r.winningCompetitor ?? '',
      })),
    );

  const btn = 'px-3 py-1.5 text-xs rounded-lg';
  const actions = (r: RFP) => {
    const open = (action: BidAction) => setDialog({ rfp: r, action });
    switch (bidOf(r)) {
      case BidStatus.PREPARING:
        return r.status === RFPStatus.APPROVED ? (
          <>
            <button type="button" onClick={() => open('submit')} className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`}>Submit bid</button>
            <button type="button" onClick={() => open('no-bid')} className={`${btn} border border-gray-300 hover:bg-gray-50`}>No bid</button>
          </>
        ) : null;
      case BidStatus.SUBMITTED:
      case BidStatus.SHORTLISTED:
        return (
          <>
            {bidOf(r) === BidStatus.SUBMITTED && (
              <button type="button" onClick={() => open('shortlist')} className={`${btn} bg-purple-600 hover:bg-purple-700 text-white`}>Shortlisted</button>
            )}
            <button type="button" onClick={() => open('won')} className={`${btn} bg-green-600 hover:bg-green-700 text-white`}>Won</button>
            <button type="button" onClick={() => open('lost')} className={`${btn} border border-red-200 text-red-700 hover:bg-red-50`}>Lost</button>
          </>
        );
      case BidStatus.WON:
        return r.relatedOrderId ? (
          <Link href={`/sales/orders/${r.relatedOrderId}`} className={`${btn} border border-gray-300 hover:bg-gray-50`}>Order {r.relatedOrderNumber}</Link>
        ) : null;
      default:
        return null;
    }
  };

  return (
    <div className="w-full px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => window.history.back()} aria-label="Back" className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-600">{subtitle}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button type="button" onClick={exportRows} disabled={!visible.length}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Bids</p>
          <p className="text-2xl font-bold">{rows.length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Value</p>
          <p className="text-2xl font-bold">{money(rows.reduce((s, r) => s + (value(r) || 0), 0))}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">{winRate === null ? 'Awaiting a decision' : 'Win rate (decided here)'}</p>
          <p className="text-2xl font-bold">
            {winRate === null ? rows.filter((r) => [BidStatus.SUBMITTED, BidStatus.SHORTLISTED].includes(bidOf(r))).length : `${winRate}%`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search RFP, title, customer…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        {stageOptions.length > 1 && (
          <select value={stage} onChange={(e) => setStage(e.target.value as 'all' | BidStatus)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="all">All</option>
            {stageOptions.map((s) => (
              <option key={s} value={s}>{BID_LABEL[s]}</option>
            ))}
          </select>
        )}
      </div>

      {notice && <div className="p-3 rounded-lg bg-green-50 text-green-800 text-sm">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {loading ? (
        <div className="p-6 text-gray-500 text-sm">Loading bids…</div>
      ) : !visible.length ? (
        <div className="p-6 text-gray-500 text-sm bg-white border rounded-lg">No bids here.</div>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => {
            const left = validityLeft(r);
            return (
              <div key={r.id} className="bg-white border rounded-lg p-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[240px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link href={`/sales/rfp/view/${r.id}`} className="font-semibold text-gray-900 hover:underline">{r.rfpNumber}</Link>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TONE[bidOf(r)]}`}>{BID_LABEL[bidOf(r)]}</span>
                      {left !== null && [BidStatus.SUBMITTED, BidStatus.SHORTLISTED].includes(bidOf(r)) && (
                        <span className={`text-xs ${left < 0 ? 'text-red-600' : left <= 7 ? 'text-amber-600' : 'text-gray-500'}`}>
                          {left < 0 ? `Validity ended ${-left} days ago` : `Valid ${left} more days`}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-800">{r.title}</p>
                    <p className="text-sm text-gray-600">{r.customerName}</p>
                    <p className="text-xs text-gray-500">
                      Deadline {day(r.submissionDeadline)}
                      {r.proposalSubmittedDate ? ` · Submitted ${day(r.proposalSubmittedDate)}` : ''}
                      {r.decisionDate ? ` · Decided ${day(r.decisionDate)}` : ''} · {(r.items ?? []).length} line{(r.items ?? []).length === 1 ? '' : 's'}
                    </p>
                    {r.shortlistNotes && <p className="text-xs text-purple-700">{r.shortlistNotes}</p>}
                    {r.lostReason && (
                      <p className="text-xs text-red-600">
                        {r.bidStatus === BidStatus.NO_BID ? 'Not bid' : 'Lost'}: {r.lostReason}
                        {r.winningCompetitor ? ` (won by ${r.winningCompetitor})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="text-right space-y-2">
                    <p className="text-lg font-bold text-gray-900">{money(value(r), r.currency)}</p>
                    <div className="flex flex-wrap gap-2 justify-end">{actions(r)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dialog && <BidModal rfp={dialog.rfp} action={dialog.action} onClose={() => setDialog(null)} onDone={done} />}
    </div>
  );
}
