'use client';

import React, { useEffect, useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import {
  estimationAnalyticsService,
  OutcomeInput,
  WinLossRecord,
} from '@/services/estimation-analytics.service';

const OUTCOMES: { value: OutcomeInput['status']; label: string }[] = [
  { value: 'Won', label: 'Won: the customer placed the order' },
  { value: 'Lost', label: 'Lost to a competitor or cancelled' },
  { value: 'No Bid', label: 'No bid: we declined to quote' },
  { value: 'Withdrawn', label: 'Withdrawn by the customer' },
];

/**
 * Records what the customer decided on an approved estimate. Won moves the
 * estimate to "Converted to Order"; the win/loss analysis reads these records.
 */
export default function OutcomeDialog({
  estimateId,
  estimateNumber,
  customerName,
  onClose,
  onSaved,
}: {
  estimateId: string;
  estimateNumber: string;
  customerName?: string;
  onClose: () => void;
  onSaved: (record: WinLossRecord) => void;
}) {
  const [status, setStatus] = useState<OutcomeInput['status']>('Won');
  const [reason, setReason] = useState('');
  const [competitorName, setCompetitorName] = useState('');
  const [competitorPrice, setCompetitorPrice] = useState('');
  const [actualAmount, setActualAmount] = useState('');
  const [decisionDate, setDecisionDate] = useState(new Date().toISOString().slice(0, 10));
  const [existing, setExisting] = useState<WinLossRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    estimationAnalyticsService
      .getOutcome(estimateId)
      .then((r) => {
        if (!active || !r) return;
        setExisting(r);
        if (r.status !== 'Pending') setStatus(r.status);
        setReason(r.winLossReason ?? '');
        setCompetitorName(r.competitorName ?? '');
        setCompetitorPrice(r.competitorPrice != null ? String(r.competitorPrice) : '');
        setActualAmount(r.actualAmount != null ? String(r.actualAmount) : '');
        if (r.decisionDate) setDecisionDate(String(r.decisionDate).slice(0, 10));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [estimateId]);

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await estimationAnalyticsService.recordOutcome(estimateId, {
        status,
        reason: reason.trim() || undefined,
        competitorName: competitorName.trim() || undefined,
        competitorPrice: num(competitorPrice),
        actualAmount: status === 'Won' ? num(actualAmount) : undefined,
        decisionDate,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the outcome');
    } finally {
      setBusy(false);
    }
  };

  const input = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
  return (
    <Shell
      title={`Customer decision on ${estimateNumber}`}
      subtitle={
        existing
          ? `Recorded as ${existing.status}${existing.createdBy ? ` by ${existing.createdBy}` : ''}; saving corrects it.`
          : customerName
      }
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Record outcome"
      busy={busy}
      error={error}
    >
      <fieldset className="space-y-1 text-sm">
        <legend className="font-medium text-gray-800">Outcome</legend>
        {OUTCOMES.map((o) => (
          <label key={o.value} className="flex items-center gap-2">
            <input type="radio" name="outcome" checked={status === o.value} onChange={() => setStatus(o.value)} />
            {o.label}
          </label>
        ))}
      </fieldset>
      <label className="block text-sm">
        <span className="font-medium text-gray-800">Reason{status === 'Lost' ? ' (required)' : ''}</span>
        <textarea className={input} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {status === 'Won' ? (
        <label className="block text-sm">
          <span className="font-medium text-gray-800">Order value, if different from our price</span>
          <input className={input} type="number" min={0} step="0.01" value={actualAmount} onChange={(e) => setActualAmount(e.target.value)} />
        </label>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="font-medium text-gray-800">Competitor</span>
            <input className={input} value={competitorName} onChange={(e) => setCompetitorName(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-gray-800">Their price</span>
            <input className={input} type="number" min={0} step="0.01" value={competitorPrice} onChange={(e) => setCompetitorPrice(e.target.value)} />
          </label>
        </div>
      )}
      <label className="block text-sm">
        <span className="font-medium text-gray-800">Decision date</span>
        <input className={input} type="date" value={decisionDate} onChange={(e) => setDecisionDate(e.target.value)} />
      </label>
    </Shell>
  );
}
