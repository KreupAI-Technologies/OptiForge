'use client';

import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Save } from 'lucide-react';
import { FinanceService } from '@/services/finance.service';

const METHODS = [
  'Cash',
  'Cheque',
  'Bank Transfer',
  'UPI',
  'Credit Card',
  'Debit Card',
  'NEFT',
  'RTGS',
  'IMPS',
  'Demand Draft',
  'Other',
];

const FIELDS = [
  { key: 'paymentDate', label: 'Payment date', type: 'date', required: true },
  { key: 'amount', label: 'Amount', type: 'number', required: true },
  { key: 'referenceNumber', label: 'Reference number', type: 'text' },
  { key: 'transactionReference', label: 'Bank transaction reference', type: 'text' },
  { key: 'bankName', label: 'Bank', type: 'text' },
] as const;

const CHEQUE_FIELDS = [
  { key: 'chequeNumber', label: 'Cheque number', type: 'text', required: true },
  { key: 'chequeDate', label: 'Cheque date', type: 'date', required: true },
] as const;

type FieldKey = (typeof FIELDS)[number]['key'] | (typeof CHEQUE_FIELDS)[number]['key'];
type FormState = Record<FieldKey | 'paymentMethod' | 'description' | 'notes', string>;

interface Payment {
  id: string;
  paymentNumber: string;
  paymentType: string;
  partyName: string;
  currency?: string;
  isPosted?: boolean;
  [key: string]: unknown;
}

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500';
const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Corrects a payment that is not posted yet; a posted one is changed by reversing it. */
export default function PaymentEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const p = (await FinanceService.getPayment(id)) as unknown as Payment | null;
        if (cancelled) return;
        if (!p?.id) throw new Error('Payment not found');
        setPayment(p);
        setForm({
          paymentDate: text(p.paymentDate).slice(0, 10),
          amount: text(p.amount),
          paymentMethod: text(p.paymentMethod) || 'Bank Transfer',
          referenceNumber: text(p.referenceNumber),
          transactionReference: text(p.transactionReference),
          bankName: text(p.bankName),
          chequeNumber: text(p.chequeNumber),
          chequeDate: text(p.chequeDate).slice(0, 10),
          description: text(p.description),
          notes: text(p.notes),
        });
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the payment');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || saving) return;
    const amount = Number(form.amount);
    if (!(amount > 0)) {
      setError('Enter an amount above 0');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { chequeNumber, chequeDate, ...rest } = form;
      await FinanceService.updatePayment(id, {
        ...rest,
        amount,
        ...(form.paymentMethod === 'Cheque' ? { chequeNumber, chequeDate } : {}),
      });
      router.push(`/finance/payments/view/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update the payment');
      setSaving(false);
    }
  };

  const posted = Boolean(payment?.isPosted);
  const fields = form?.paymentMethod === 'Cheque' ? [...FIELDS, ...CHEQUE_FIELDS] : FIELDS;

  return (
    <div className="p-6 w-full space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={() => router.back()} aria-label="Back" className="p-2 hover:bg-gray-100 rounded-lg">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Edit Payment</h1>
          <p className="text-gray-600 mt-1">
            {payment ? `${payment.paymentNumber} · ${payment.paymentType} · ${payment.partyName}` : error ? '' : 'Loading…'}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}
      {posted && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This payment is posted to the ledger, so it can no longer be edited.
        </div>
      )}

      {form && !posted && (
        <form onSubmit={save} className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="paymentMethod" className="block text-sm font-medium text-gray-700 mb-1">Payment method</label>
              <select
                id="paymentMethod"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className={input}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            {fields.map((f) => (
              <div key={f.key}>
                <label htmlFor={f.key} className="block text-sm font-medium text-gray-700 mb-1">
                  {f.label}
                  {f.key === 'amount' && payment?.currency ? ` (${payment.currency})` : ''}
                </label>
                <input
                  id={f.key}
                  type={f.type}
                  step={f.type === 'number' ? '0.01' : undefined}
                  required={'required' in f}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className={input}
                />
              </div>
            ))}
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input id="description" type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={input} />
          </div>
          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea id="notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={input} />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      )}
    </div>
  );
}
