'use client';

import React, { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { customer360Service } from '@/services/customer-360.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** Logs a call, email, meeting or note on a customer's interaction timeline. */
export function LogInteractionDialog({
  customerId,
  customerName,
  onClose,
  onSaved,
}: {
  customerId: string;
  customerName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<'call' | 'email' | 'meeting' | 'note'>('call');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [outcome, setOutcome] = useState('');
  const [when, setWhen] = useState(() => new Date().toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (subject.trim().length < 3) return setError('Enter a subject');
    setBusy(true);
    setError(null);
    try {
      await customer360Service.logInteraction({
        customerId,
        type,
        subject: subject.trim(),
        description: description.trim() || undefined,
        outcome: outcome.trim() || undefined,
        dateTime: new Date(when).toISOString(),
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="Log interaction" subtitle={customerName} onClose={onClose} onSubmit={submit} submitLabel="Log" busy={busy} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Type
          <select className={input} value={type} onChange={(e) => setType(e.target.value as any)}>
            <option value="call">Call</option>
            <option value="email">Email</option>
            <option value="meeting">Meeting</option>
            <option value="note">Note</option>
          </select>
        </label>
        <label className="text-sm">
          When
          <input type="datetime-local" className={input} value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>
      <label className="text-sm block">
        Subject
        <input className={input} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label className="text-sm block">
        Notes
        <textarea className={input} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="text-sm block">
        Outcome
        <input className={input} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="e.g. demo agreed" />
      </label>
    </Shell>
  );
}
