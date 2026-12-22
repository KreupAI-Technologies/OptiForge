'use client';

import React, { useEffect, useState } from 'react';
import { Mail, X } from 'lucide-react';
import { InvoiceService, PartyStatement } from '@/services/invoice.service';
import { exportToCsv } from '@/lib/export';

interface StatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  partyId?: string;
  partyName?: string;
  side?: 'Customer' | 'Vendor';
  defaultEmail?: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Periods offered for a statement, relative to today. */
function period(key: string): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case 'last_month':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'current_quarter': {
      const q = Math.floor(m / 3) * 3;
      return { from: iso(new Date(y, q, 1)), to: iso(now) };
    }
    case 'last_90':
      return { from: iso(new Date(now.getTime() - 89 * 86_400_000)), to: iso(now) };
    case 'current_year':
      return { from: iso(new Date(y, 0, 1)), to: iso(now) };
    default:
      return { from: iso(new Date(y, m, 1)), to: iso(now) };
  }
}

const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Statement of account for one customer or vendor, read from the posted
 * ledger, to review, download as CSV or email.
 */
export function StatementModal({ isOpen, onClose, partyId, partyName, side = 'Customer', defaultEmail }: StatementModalProps) {
  const [periodKey, setPeriodKey] = useState('current_month');
  const [range, setRange] = useState(period('current_month'));
  const [statement, setStatement] = useState<PartyStatement | null>(null);
  const [loading, setLoading] = useState(false);
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTo(defaultEmail ?? '');
      setNotice(null);
      setError(null);
    }
  }, [isOpen, defaultEmail]);

  useEffect(() => {
    if (!isOpen || !partyId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    InvoiceService.getStatement(partyId, { ...range, side })
      .then((s) => !cancelled && setStatement(s))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isOpen, partyId, range, side]);

  if (!isOpen || !partyId) return null;

  const send = async () => {
    const recipients = to.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
    if (!recipients.length) {
      setError('Enter at least one email address');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const { queued } = await InvoiceService.sendStatement(partyId, {
        to: recipients,
        from: range.from,
        toDate: range.to,
        side,
        message: message.trim() || undefined,
      });
      setNotice(`Statement emailed to ${queued} recipient${queued === 1 ? '' : 's'}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send the statement');
    } finally {
      setSending(false);
    }
  };

  const download = () => {
    if (!statement) return;
    exportToCsv(`statement-${(partyName || partyId).replace(/\W+/g, '-')}-${range.from}-${range.to}`, [
      { date: range.from, reference: '', type: 'Opening balance', debit: '', credit: '', balance: statement.openingBalance },
      ...statement.lines,
      { date: range.to, reference: '', type: 'Closing balance', debit: '', credit: '', balance: statement.closingBalance },
    ], [
      { key: 'date', label: 'Date' },
      { key: 'reference', label: 'Reference' },
      { key: 'type', label: 'Type' },
      { key: 'debit', label: 'Debit' },
      { key: 'credit', label: 'Credit' },
      { key: 'balance', label: 'Balance' },
    ]);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-violet-600 to-purple-600 text-white px-3 py-2 flex justify-between items-center rounded-t-lg">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-lg">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Statement of Account</h2>
              <p className="text-violet-100 text-sm">{partyName || statement?.partyName || partyId}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-white hover:bg-white/20 p-2 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-2 text-sm">
            <label>
              <span className="block font-medium text-gray-700 mb-1">Period</span>
              <select
                value={periodKey}
                onChange={(e) => {
                  setPeriodKey(e.target.value);
                  if (e.target.value !== 'custom') setRange(period(e.target.value));
                }}
                className="px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="current_month">This month</option>
                <option value="last_month">Last month</option>
                <option value="current_quarter">This quarter</option>
                <option value="last_90">Last 90 days</option>
                <option value="current_year">This calendar year</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            {periodKey === 'custom' && (
              <>
                <label>
                  <span className="block font-medium text-gray-700 mb-1">From</span>
                  <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="px-3 py-2 border border-gray-300 rounded-lg" />
                </label>
                <label>
                  <span className="block font-medium text-gray-700 mb-1">To</span>
                  <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="px-3 py-2 border border-gray-300 rounded-lg" />
                </label>
              </>
            )}
            <button onClick={download} disabled={!statement} className="ml-auto px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
              Download CSV
            </button>
          </div>

          <div className="border border-gray-200 rounded-lg overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-2 py-1 text-left">Date</th>
                  <th className="px-2 py-1 text-left">Reference</th>
                  <th className="px-2 py-1 text-left">Type</th>
                  <th className="px-2 py-1 text-right">Debit</th>
                  <th className="px-2 py-1 text-right">Credit</th>
                  <th className="px-2 py-1 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={6} className="px-2 py-3 text-center text-gray-500">Loading…</td>
                  </tr>
                )}
                {statement && !loading && (
                  <>
                    <tr className="bg-gray-50/50">
                      <td className="px-2 py-1">{statement.from}</td>
                      <td className="px-2 py-1" colSpan={4}>Opening balance</td>
                      <td className="px-2 py-1 text-right font-medium">{money(statement.openingBalance)}</td>
                    </tr>
                    {(statement.lines ?? []).map((l, i) => (
                      <tr key={i} className="border-t border-gray-100">
                        <td className="px-2 py-1">{l.date}</td>
                        <td className="px-2 py-1 font-mono">{l.reference}</td>
                        <td className="px-2 py-1">{l.type}</td>
                        <td className="px-2 py-1 text-right">{l.debit ? money(l.debit) : ''}</td>
                        <td className="px-2 py-1 text-right">{l.credit ? money(l.credit) : ''}</td>
                        <td className="px-2 py-1 text-right">{money(l.balance)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
                      <td className="px-2 py-1">{statement.to}</td>
                      <td className="px-2 py-1" colSpan={4}>Closing balance</td>
                      <td className="px-2 py-1 text-right">{money(statement.closingBalance)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
            <label>
              <span className="block font-medium text-gray-700 mb-1">Email to</span>
              <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="accounts@customer.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </label>
            <label>
              <span className="block font-medium text-gray-700 mb-1">Covering note</span>
              <input value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </label>
          </div>
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
          {notice && <p className="text-sm text-green-800 bg-green-50 border border-green-200 rounded p-2">{notice}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
              Close
            </button>
            <button onClick={send} disabled={sending || !statement} className="px-4 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 disabled:opacity-50">
              {sending ? 'Sending…' : 'Email statement'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StatementModal;
