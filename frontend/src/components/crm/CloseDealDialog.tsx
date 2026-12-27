'use client';

import { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';

interface Props {
  dealName: string;
  won: boolean;
  onCancel: () => void;
  /** Saves the result; a rejection is shown and the dialog stays open. */
  onConfirm: (result: { winReason?: string; lossReason?: string; competitor?: string }) => Promise<void>;
}

const field = 'mt-1 h-8 w-full rounded border border-gray-300 px-2 text-sm font-normal';

/** Asks why a deal was won or lost before it moves to that stage. */
export function CloseDealDialog({ dealName, won, onCancel, onConfirm }: Props) {
  const [reason, setReason] = useState('');
  const [competitor, setCompetitor] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm({
        [won ? 'winReason' : 'lossReason']: reason.trim(),
        ...(competitor.trim() ? { competitor: competitor.trim() } : {}),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the result');
      setBusy(false);
    }
  };

  return (
    <Shell
      title={won ? 'Mark as won' : 'Mark as lost'}
      subtitle={dealName}
      onClose={onCancel}
      onSubmit={save}
      submitLabel="Save"
      busy={busy}
      error={error}
    >
      <label className="block text-sm font-medium text-gray-700">
        {won ? 'Win reason' : 'Loss reason'} *
        <input autoFocus required value={reason} onChange={(e) => setReason(e.target.value)} className={field} />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        {won ? 'Won against' : 'Lost to'}
        <input value={competitor} onChange={(e) => setCompetitor(e.target.value)} className={field} />
      </label>
    </Shell>
  );
}
