'use client';

import React, { useState } from 'react';
import { RFP } from '@/types/rfp';
import { RFPService } from '@/services/rfp.service';
import { Shell } from '@/components/sales/DialogShell';

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);
const today = () => new Date().toISOString().slice(0, 10);

export type BidAction = 'submit' | 'shortlist' | 'won' | 'lost' | 'no-bid';

function useRun(onDone: (r: RFP) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<RFP>) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

/** One dialog per bid step: submit (prices per line), shortlist, won, lost, no bid. */
export default function BidModal({
  rfp,
  action,
  onClose,
  onDone,
}: {
  rfp: RFP;
  action: BidAction;
  onClose: () => void;
  onDone: (r: RFP) => void;
}) {
  const { busy, error, setError, run } = useRun(onDone);
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries((rfp.items ?? []).map((i) => [i.id, rfp.bidPrices?.[i.id] !== undefined ? String(rfp.bidPrices[i.id]) : ''])),
  );
  const [validityDays, setValidityDays] = useState(String(rfp.proposalValidityDays ?? 30));
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [awardedValue, setAwardedValue] = useState(rfp.proposalValue ? String(rfp.proposalValue) : '');
  const [po, setPo] = useState('');
  const [reason, setReason] = useState('');
  const [competitor, setCompetitor] = useState('');
  const subtitle = `${rfp.rfpNumber} · ${rfp.customerName}`;
  const total = (rfp.items ?? []).reduce((s, i) => s + (Number(prices[i.id]) || 0) * (Number(i.quantity) || 0), 0);

  if (action === 'submit') {
    return (
      <Shell
        title="Submit bid to the customer"
        subtitle={subtitle}
        onClose={onClose}
        busy={busy}
        error={error}
        submitLabel="Submit bid"
        wide
        onSubmit={() => {
          const missing = (rfp.items ?? []).find((i) => prices[i.id] === '' || !(Number(prices[i.id]) >= 0));
          if (missing) return setError(`Give the bid price for ${missing.itemName}`);
          run(() =>
            RFPService.submitBid(rfp.id, {
              prices: Object.fromEntries((rfp.items ?? []).map((i) => [i.id, Number(prices[i.id])])),
              validityDays: Number(validityDays) || undefined,
              submittedDate: date,
              notes: notes || undefined,
            }),
          );
        }}
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-1">Line</th>
              <th className="py-1 text-right">Qty</th>
              <th className="py-1 text-right">Our cost</th>
              <th className="py-1 text-right w-36">Bid unit price</th>
              <th className="py-1 text-right">Line value</th>
            </tr>
          </thead>
          <tbody>
            {(rfp.items ?? []).map((i) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="py-1">{i.itemName}</td>
                <td className="py-1 text-right">
                  {i.quantity} {i.unit}
                </td>
                <td className="py-1 text-right text-gray-500">{i.estimatedCost ? money(i.estimatedCost, rfp.currency) : '—'}</td>
                <td className="py-1 text-right">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className="w-32 px-2 py-1 border border-gray-300 rounded text-right"
                    value={prices[i.id]}
                    onChange={(e) => setPrices((p) => ({ ...p, [i.id]: e.target.value }))}
                  />
                </td>
                <td className="py-1 text-right">{money((Number(prices[i.id]) || 0) * i.quantity, rfp.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-sm font-medium text-right">Bid value {money(total, rfp.currency)}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-gray-700">Submitted on</span>
            <input type="date" className={input} value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="text-gray-700">Valid for (days)</span>
            <input type="number" min={1} className={input} value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="text-gray-700">Notes</span>
          <textarea className={input} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </Shell>
    );
  }

  if (action === 'shortlist') {
    return (
      <Shell title="Customer shortlisted our bid" subtitle={subtitle} onClose={onClose} busy={busy} error={error} submitLabel="Record shortlist"
        onSubmit={() => run(() => RFPService.shortlistBid(rfp.id, notes || undefined))}>
        <label className="block text-sm">
          <span className="text-gray-700">Notes (next steps, presentation date…)</span>
          <textarea className={input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </Shell>
    );
  }

  if (action === 'won') {
    return (
      <Shell title="Bid won" subtitle={subtitle} onClose={onClose} busy={busy} error={error} submitLabel="Record win and raise order"
        onSubmit={() =>
          run(() =>
            RFPService.wonBid(rfp.id, {
              awardedValue: awardedValue ? Number(awardedValue) : undefined,
              customerPoNumber: po || undefined,
              decisionDate: date,
            }),
          )
        }>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-gray-700">Awarded value</span>
            <input type="number" min={0} step="any" className={input} value={awardedValue} onChange={(e) => setAwardedValue(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="text-gray-700">Awarded on</span>
            <input type="date" className={input} value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="text-gray-700">Customer PO number</span>
          <input className={input} value={po} onChange={(e) => setPo(e.target.value)} />
        </label>
        <p className="text-sm text-gray-600">A draft sales order is raised with the RFP lines at the bid prices, for confirmation and approval.</p>
      </Shell>
    );
  }

  if (action === 'lost') {
    return (
      <Shell title="Bid lost" subtitle={subtitle} onClose={onClose} busy={busy} error={error} submitLabel="Record loss"
        onSubmit={() =>
          reason.trim()
            ? run(() => RFPService.lostBid(rfp.id, { reason: reason.trim(), competitor: competitor || undefined, decisionDate: date }))
            : setError('Give the reason')
        }>
        <label className="block text-sm">
          <span className="text-gray-700">Why we lost</span>
          <textarea className={input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-gray-700">Won by</span>
            <input className={input} value={competitor} onChange={(e) => setCompetitor(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="text-gray-700">Decided on</span>
            <input type="date" className={input} value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Decline to bid" subtitle={subtitle} onClose={onClose} busy={busy} error={error} submitLabel="Record no bid"
      onSubmit={() => (reason.trim() ? run(() => RFPService.noBid(rfp.id, reason.trim())) : setError('Give the reason'))}>
      <label className="block text-sm">
        <span className="text-gray-700">Reason</span>
        <textarea className={input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
    </Shell>
  );
}
