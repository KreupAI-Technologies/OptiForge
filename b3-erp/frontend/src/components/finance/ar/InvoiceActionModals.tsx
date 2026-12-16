'use client';

import React, { useEffect, useState } from 'react';
import { DollarSign, Mail, X, XCircle } from 'lucide-react';
import {
  Invoice,
  InvoiceService,
  PAYMENT_METHODS,
  RecordPaymentInput,
} from '@/services/invoice.service';

const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n || 0);

function Shell({
  title,
  subtitle,
  icon,
  tone,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  tone: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className={`sticky top-0 ${tone} text-white px-3 py-2 flex justify-between items-center rounded-t-lg`}>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-lg">{icon}</div>
            <div>
              <h2 className="text-lg font-bold">{title}</h2>
              {subtitle && <p className="text-white/80 text-sm">{subtitle}</p>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-white hover:bg-white/20 p-2 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const input =
  'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent';

// ============================================================================
// Record payment
// ============================================================================

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  /** Called with the new receipt number after it is saved. */
  onRecorded?: (paymentNumber: string) => void;
}

/**
 * Records money received against a posted invoice. It is saved as a draft
 * receipt in Finance > Payments; approving and posting it there settles the
 * invoice and posts the bank and receivable entries.
 */
export function RecordPaymentModal({ isOpen, onClose, invoice, onRecorded }: RecordPaymentModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<RecordPaymentInput>({
    paymentDate: today,
    paymentMethod: 'Bank Transfer',
    amount: 0,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && invoice) {
      setForm({ paymentDate: today, paymentMethod: 'Bank Transfer', amount: invoice.amountDue });
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, invoice?.id]);

  if (!isOpen || !invoice) return null;

  const tds = Number(form.tdsAmount || 0);
  const after = Math.round((invoice.amountDue - Number(form.amount || 0) - tds) * 100) / 100;
  const set = <K extends keyof RecordPaymentInput>(k: K, v: RecordPaymentInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await InvoiceService.recordPayment(invoice, form);
      onRecorded?.(saved.paymentNumber);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record the payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell
      title="Record Payment"
      subtitle={`Invoice ${invoice.invoiceNumber} · ${invoice.partyName}`}
      icon={<DollarSign className="w-5 h-5" />}
      tone="bg-gradient-to-r from-emerald-600 to-teal-600"
      onClose={onClose}
    >
      <form onSubmit={submit} className="p-4 space-y-3">
        {!invoice.isPosted && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
            This invoice is not posted yet. A payment can be recorded now, but it settles the invoice only once
            the invoice is posted.
          </p>
        )}
        <div className="grid grid-cols-3 gap-2 text-sm bg-emerald-50 border border-emerald-200 rounded-lg p-3">
          <div>
            <div className="text-emerald-700">Invoice total</div>
            <div className="font-bold">{money(invoice.totalAmount, invoice.currency)}</div>
          </div>
          <div>
            <div className="text-emerald-700">Still owed</div>
            <div className="font-bold">{money(invoice.amountDue, invoice.currency)}</div>
          </div>
          <div>
            <div className="text-emerald-700">After this</div>
            <div className={`font-bold ${after < 0 ? 'text-red-600' : after === 0 ? 'text-green-700' : 'text-orange-600'}`}>
              {money(after, invoice.currency)}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">Date received *</span>
            <input type="date" required value={form.paymentDate} max={today} onChange={(e) => set('paymentDate', e.target.value)} className={input} />
          </label>
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">Amount received *</span>
            <input
              type="number"
              required
              min={0.01}
              step="0.01"
              value={form.amount || ''}
              onChange={(e) => set('amount', Number(e.target.value))}
              className={input}
            />
          </label>
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">Method *</span>
            <select value={form.paymentMethod} onChange={(e) => set('paymentMethod', e.target.value as RecordPaymentInput['paymentMethod'])} className={input}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">TDS deducted by customer</span>
            <input type="number" min={0} step="0.01" value={form.tdsAmount || ''} onChange={(e) => set('tdsAmount', Number(e.target.value))} className={input} />
          </label>
          {form.paymentMethod === 'Cheque' || form.paymentMethod === 'Demand Draft' ? (
            <>
              <label className="text-sm">
                <span className="block font-medium text-gray-700 mb-1">Cheque / DD number *</span>
                <input required value={form.chequeNumber ?? ''} onChange={(e) => set('chequeNumber', e.target.value)} className={input} />
              </label>
              <label className="text-sm">
                <span className="block font-medium text-gray-700 mb-1">Cheque date</span>
                <input type="date" value={form.chequeDate ?? ''} onChange={(e) => set('chequeDate', e.target.value)} className={input} />
              </label>
            </>
          ) : (
            <label className="text-sm col-span-2">
              <span className="block font-medium text-gray-700 mb-1">Bank / UPI reference</span>
              <input value={form.reference ?? ''} onChange={(e) => set('reference', e.target.value)} className={input} />
            </label>
          )}
          <label className="text-sm col-span-2">
            <span className="block font-medium text-gray-700 mb-1">Notes</span>
            <textarea rows={2} value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} className={input} />
          </label>
        </div>
        <p className="text-xs text-gray-500">
          Saved as a draft receipt in Finance &gt; Payments. The invoice balance changes when the receipt is approved
          and posted there.
        </p>
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={saving || after < 0} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50">
            {saving ? 'Saving…' : 'Record payment'}
          </button>
        </div>
      </form>
    </Shell>
  );
}

// ============================================================================
// Email invoice
// ============================================================================

interface SendInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  /** Customer email to start with. */
  defaultTo?: string;
  onSent?: (queued: number) => void;
}

/** Emails a posted invoice to one or more addresses. */
export function SendInvoiceModal({ isOpen, onClose, invoice, defaultTo, onSent }: SendInvoiceModalProps) {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && invoice) {
      setTo(defaultTo ?? '');
      setSubject(`Invoice ${invoice.invoiceNumber}`);
      setMessage('');
      setError(null);
    }
  }, [isOpen, invoice, defaultTo]);

  if (!isOpen || !invoice) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const recipients = to.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
    if (!recipients.length) {
      setError('Enter at least one email address');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const { queued } = await InvoiceService.sendInvoice(invoice.id, {
        to: recipients,
        subject: subject.trim() || undefined,
        message: message.trim() || undefined,
      });
      onSent?.(queued);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send the invoice');
    } finally {
      setSending(false);
    }
  };

  return (
    <Shell
      title="Email Invoice"
      subtitle={`${invoice.invoiceNumber} · ${invoice.partyName}`}
      icon={<Mail className="w-5 h-5" />}
      tone="bg-gradient-to-r from-blue-600 to-indigo-600"
      onClose={onClose}
    >
      <form onSubmit={submit} className="p-4 space-y-3">
        {!invoice.isPosted && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
            Only a posted invoice can be sent. Submit, approve and post it first.
          </p>
        )}
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">To *</span>
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="accounts@customer.com, cfo@customer.com" className={input} />
        </label>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={input} />
        </label>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Message</span>
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Leave empty for the standard message with the invoice number, amount and due date."
            className={input}
          />
        </label>
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={sending || !invoice.isPosted} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </Shell>
  );
}

// ============================================================================
// Void invoice
// ============================================================================

interface VoidInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  onVoided?: (invoice: Invoice) => void;
}

/** Cancels an unposted invoice, or voids a posted one with a full credit note. */
export function VoidInvoiceModal({ isOpen, onClose, invoice, onVoided }: VoidInvoiceModalProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen || !invoice) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const done = await InvoiceService.voidInvoice(invoice.id, reason.trim());
      onVoided?.(done);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to void the invoice');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={invoice.isPosted ? 'Void Invoice' : 'Cancel Invoice'}
      subtitle={`${invoice.invoiceNumber} · ${money(invoice.totalAmount, invoice.currency)}`}
      icon={<XCircle className="w-5 h-5" />}
      tone="bg-gradient-to-r from-red-600 to-rose-600"
      onClose={onClose}
    >
      <form onSubmit={submit} className="p-4 space-y-3">
        <p className="text-sm text-gray-700">
          {invoice.isPosted
            ? 'A credit note for the full amount will be posted against this invoice, and the invoice will show as Void with nothing owed. This cannot be undone.'
            : 'The invoice has not been posted, so it will simply be cancelled.'}
        </p>
        {invoice.amountPaid > 0 && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
            Payments have been applied to this invoice. Reverse them first (bounce or refund in Finance &gt; Payments).
          </p>
        )}
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Reason *</span>
          <textarea rows={3} required value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
        </label>
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
            Keep invoice
          </button>
          <button
            type="submit"
            disabled={busy || !reason.trim() || invoice.amountPaid > 0}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? 'Working…' : invoice.isPosted ? 'Void invoice' : 'Cancel invoice'}
          </button>
        </div>
      </form>
    </Shell>
  );
}
