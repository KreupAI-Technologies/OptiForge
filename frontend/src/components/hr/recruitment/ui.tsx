'use client';

import { dateTimeText } from '@/lib/date-text';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Shell } from '@/components/sales/DialogShell';
import { companyCurrency } from '@/lib/currency';

export { Shell };

export const errText = (e: unknown, f = 'Something went wrong') => (e instanceof Error ? e.message : f);
export const day = (s?: string | null) => (s ? String(s).slice(0, 10) : '—');
export const when = (s?: string | null) => (s ? dateTimeText(s, 'en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const money = (n?: number | string | null) =>
  n === undefined || n === null || n === ''
    ? '—'
    : new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), maximumFractionDigits: 0 }).format(Number(n) || 0);
export const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

export const TONE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  'Pending Approval': 'bg-yellow-100 text-yellow-800',
  Rejected: 'bg-red-100 text-red-700',
  Open: 'bg-green-100 text-green-800',
  'On Hold': 'bg-orange-100 text-orange-800',
  Filled: 'bg-blue-100 text-blue-800',
  Cancelled: 'bg-gray-200 text-gray-600',
  Applied: 'bg-gray-100 text-gray-700',
  Screening: 'bg-indigo-100 text-indigo-800',
  Interview: 'bg-purple-100 text-purple-800',
  Offer: 'bg-yellow-100 text-yellow-800',
  Hired: 'bg-green-100 text-green-800',
  Withdrawn: 'bg-gray-200 text-gray-600',
  Scheduled: 'bg-blue-100 text-blue-800',
  Completed: 'bg-green-100 text-green-800',
  'No Show': 'bg-red-100 text-red-700',
  Sent: 'bg-blue-100 text-blue-800',
  Accepted: 'bg-green-100 text-green-800',
  Declined: 'bg-red-100 text-red-700',
  Expired: 'bg-orange-100 text-orange-800',
  'In progress': 'bg-blue-100 text-blue-800',
  'On hold': 'bg-orange-100 text-orange-800',
  Pending: 'bg-gray-100 text-gray-700',
  pending: 'bg-gray-100 text-gray-700',
  submitted: 'bg-blue-100 text-blue-800',
  verified: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-700',
};

export function Badge({ value }: { value: string }) {
  return <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${TONE[value] ?? 'bg-gray-100 text-gray-700'}`}>{value}</span>;
}

export function Field({
  label,
  children,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`block text-sm ${wide ? 'col-span-2' : ''}`}>
      <span className="text-gray-700">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

const TABS = [
  { href: '/hr/recruitment', label: 'Requisitions' },
  { href: '/hr/recruitment/candidates', label: 'Candidates' },
  { href: '/hr/recruitment/interviews', label: 'Interviews' },
  { href: '/hr/recruitment/offers', label: 'Offers' },
];

export function RecruitmentTabs() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 border-b border-gray-200 mb-3">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
            path === t.href ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** A dialog asking for a reason (reject, cancel, decline, withdraw). */
export function ReasonDialog({
  title,
  subtitle,
  label = 'Reason',
  submitLabel,
  optional,
  onClose,
  onSubmit,
}: {
  title: string;
  subtitle?: string;
  label?: string;
  submitLabel: string;
  optional?: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      submitLabel={submitLabel}
      busy={busy}
      error={error}
      onSubmit={async () => {
        if (!optional && !reason.trim()) return setError(`${label} is required`);
        setBusy(true);
        setError(null);
        try {
          await onSubmit(reason.trim());
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label={label}>
        <textarea className={input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Shell>
  );
}

/** Runs an action with busy/error state shared by a board. */
export function useAction(reload: () => Promise<void> | void) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const run = React.useCallback(
    async (key: string, fn: () => Promise<unknown>) => {
      setBusy(key);
      setError(null);
      try {
        await fn();
        await reload();
      } catch (e) {
        setError(errText(e));
      } finally {
        setBusy(null);
      }
    },
    [reload],
  );
  return { busy, error, setError, run };
}
