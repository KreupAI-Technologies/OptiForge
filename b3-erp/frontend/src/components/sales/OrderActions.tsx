'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, X } from 'lucide-react';
import {
  canInvoice,
  FulfilmentOrder,
  OrderStep,
  SalesFulfilmentService,
  STEP_LABEL,
  StepDetails,
  stepsFor,
} from '@/services/sales-fulfilment.service';

const today = () => new Date().toISOString().slice(0, 10);

const STEP_TONE: Record<OrderStep, string> = {
  confirm: 'bg-sky-600 hover:bg-sky-700 text-white',
  approve: 'bg-teal-600 hover:bg-teal-700 text-white',
  'start-production': 'bg-blue-600 hover:bg-blue-700 text-white',
  ready: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  ship: 'bg-purple-600 hover:bg-purple-700 text-white',
  deliver: 'bg-green-600 hover:bg-green-700 text-white',
  complete: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  cancel: 'bg-white hover:bg-red-50 text-red-700 border border-red-200',
};

/** Steps that need details before they run. */
const NEEDS_DETAILS: OrderStep[] = ['confirm', 'ship', 'deliver', 'cancel'];

function StepDialog({
  order,
  step,
  onClose,
  onDone,
}: {
  order: FulfilmentOrder;
  step: OrderStep;
  onClose: () => void;
  onDone: (o: FulfilmentOrder) => void;
}) {
  const [details, setDetails] = useState<StepDetails>({ date: today(), shippingMethod: order.shippingMethod, poNumber: order.poNumber });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof StepDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDetails((d) => ({ ...d, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'ship' && !details.carrier?.trim() && !details.trackingNumber?.trim()) {
      setError('Give the carrier or the tracking number');
      return;
    }
    if (step === 'confirm' && !details.poNumber?.trim()) {
      setError("Give the customer's PO number");
      return;
    }
    if (step === 'cancel' && !details.reason?.trim()) {
      setError('Give the reason for cancelling');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onDone(await SalesFulfilmentService.advance(order.id, step, details));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
      setBusy(false);
    }
  };

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="bg-white rounded-lg shadow-xl w-full max-w-md">
        <div className="flex justify-between items-center px-4 py-3 border-b">
          <div>
            <h2 className="font-semibold text-gray-900">{STEP_LABEL[step]}</h2>
            <p className="text-sm text-gray-500">
              {order.orderNumber} · {order.customerName}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          {step === 'ship' && (
            <>
              <label className="block text-sm">
                <span className="text-gray-700">Carrier</span>
                <input className={input} value={details.carrier ?? ''} onChange={set('carrier')} />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700">Tracking number</span>
                <input className={input} value={details.trackingNumber ?? ''} onChange={set('trackingNumber')} />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700">Shipping method</span>
                <input className={input} value={details.shippingMethod ?? ''} onChange={set('shippingMethod')} />
              </label>
            </>
          )}
          {step === 'confirm' && (
            <label className="block text-sm">
              <span className="text-gray-700">Customer PO number</span>
              <input className={input} value={details.poNumber ?? ''} onChange={set('poNumber')} />
            </label>
          )}
          {step === 'cancel' && (
            <label className="block text-sm">
              <span className="text-gray-700">Reason</span>
              <textarea className={input} rows={3} value={details.reason ?? ''} onChange={set('reason')} />
            </label>
          )}
          <label className="block text-sm">
            <span className="text-gray-700">
              {step === 'ship' ? 'Shipped on' : step === 'deliver' ? 'Delivered on' : step === 'confirm' ? 'Confirmed on' : 'Date'}
            </span>
            <input type="date" className={input} value={details.date ?? ''} max={today()} onChange={set('date')} />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 px-4 py-3 border-t bg-gray-50 rounded-b-lg">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-gray-300 bg-white">
            Close
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`px-4 py-2 text-sm rounded-lg disabled:opacity-50 ${STEP_TONE[step]}`}
          >
            {busy ? 'Saving…' : STEP_LABEL[step]}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * The fulfilment buttons an order offers in its current status, plus billing.
 * Used on the order status pages and the order detail page.
 */
export default function OrderActions({
  order,
  onChanged,
  compact = false,
  showView = true,
}: {
  order: FulfilmentOrder;
  onChanged: (o: FulfilmentOrder) => void;
  compact?: boolean;
  showView?: boolean;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<OrderStep | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string; href?: string } | null>(null);

  const run = async (step: OrderStep) => {
    if (NEEDS_DETAILS.includes(step)) {
      setDialog(step);
      return;
    }
    setBusy(step);
    setMessage(null);
    try {
      onChanged(await SalesFulfilmentService.advance(order.id, step));
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(null);
    }
  };

  const invoice = async () => {
    setBusy('invoice');
    setMessage(null);
    try {
      const r = await SalesFulfilmentService.createInvoice(order.id);
      setMessage({
        ok: true,
        text: `Draft invoice ${r.invoiceNumber} raised`,
        href: `/finance/receivables/invoices?q=${encodeURIComponent(r.invoiceNumber)}`,
      });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(null);
    }
  };

  const size = compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm';
  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap gap-2 ${compact ? '' : 'flex-col'}`}>
        {showView && (
          <button
            type="button"
            onClick={() => router.push(`/sales/orders/${order.id}`)}
            className={`${size} rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700`}
          >
            View
          </button>
        )}
        {stepsFor(order.status).map((step) => (
          <button
            key={step}
            type="button"
            disabled={busy !== null}
            onClick={() => run(step)}
            className={`${size} rounded-lg disabled:opacity-50 ${STEP_TONE[step]}`}
          >
            {busy === step ? 'Saving…' : STEP_LABEL[step]}
          </button>
        ))}
        {canInvoice(order.status) && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={invoice}
            className={`${size} rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 inline-flex items-center gap-1 disabled:opacity-50`}
          >
            <FileText className="h-3.5 w-3.5" />
            {busy === 'invoice' ? 'Raising…' : 'Raise invoice'}
          </button>
        )}
      </div>
      {message && (
        <p className={`text-xs ${message.ok ? 'text-green-700' : 'text-red-600'}`}>
          {message.text}
          {message.href && (
            <>
              {' · '}
              <a className="underline" href={message.href}>
                open
              </a>
            </>
          )}
        </p>
      )}
      {dialog && (
        <StepDialog
          order={order}
          step={dialog}
          onClose={() => setDialog(null)}
          onDone={(o) => {
            setDialog(null);
            onChanged(o);
          }}
        />
      )}
    </div>
  );
}
