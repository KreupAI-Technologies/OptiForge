'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SalesFulfilmentService, FulfilmentOrder } from '@/services/sales-fulfilment.service';
import { warehouseService } from '@/services/warehouse.service';
import {
  Disposition,
  RETURN_REASONS,
  Returnable,
  ReturnResolution,
  SalesReturn,
  SalesReturnsService,
} from '@/services/sales-returns.service';

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n || 0);

export function Shell({
  title,
  subtitle,
  onClose,
  onSubmit,
  submitLabel,
  busy,
  error,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className={`bg-white rounded-lg shadow-xl w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] flex flex-col`}
      >
        <div className="flex justify-between items-center px-4 py-3 border-b">
          <div>
            <h2 className="font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 space-y-3 overflow-y-auto">{children}</div>
        <div className="px-4 py-3 border-t bg-gray-50 rounded-b-lg space-y-2">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-gray-300 bg-white">
              Close
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">
              {busy ? 'Saving…' : submitLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function useAction(onDone: (r: SalesReturn) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<SalesReturn>) => {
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

/** Raise a return against a shipped or delivered order. */
export function NewReturnModal({
  resolution: initialResolution = 'refund',
  onClose,
  onDone,
}: {
  resolution?: ReturnResolution;
  onClose: () => void;
  onDone: (r: SalesReturn) => void;
}) {
  const { busy, error, setError, run } = useAction(onDone);
  const [orders, setOrders] = useState<FulfilmentOrder[]>([]);
  const [orderId, setOrderId] = useState('');
  const [info, setInfo] = useState<Returnable | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [resolution, setResolution] = useState<ReturnResolution>(initialResolution);
  const [reasonCategory, setReasonCategory] = useState(RETURN_REASONS[0]);
  const [returnReason, setReturnReason] = useState('');
  const [restockingFee, setRestockingFee] = useState('');
  const [shippingRefund, setShippingRefund] = useState('');

  useEffect(() => {
    SalesFulfilmentService.list(['shipped', 'delivered', 'completed'])
      .then(setOrders)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load orders'));
  }, [setError]);

  useEffect(() => {
    setInfo(null);
    setQty({});
    if (!orderId) return;
    SalesReturnsService.returnable(orderId)
      .then(setInfo)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the order'));
  }, [orderId, setError]);

  const lines = (info?.lines ?? [])
    .map((l) => ({ orderItemId: l.orderItemId, quantity: Number(qty[l.orderItemId]) || 0 }))
    .filter((l) => l.quantity > 0);
  const value = (info?.lines ?? []).reduce((s, l) => s + (Number(qty[l.orderItemId]) || 0) * l.unitPrice, 0);

  const submit = () => {
    if (!orderId) return setError('Choose the order');
    if (!lines.length) return setError('Enter the quantity coming back on at least one line');
    const reason = returnReason.trim() || reasonCategory;
    run(() =>
      SalesReturnsService.create({
        orderId,
        resolution,
        reasonCategory,
        returnReason: reason,
        restockingFee: Number(restockingFee) || undefined,
        shippingRefund: Number(shippingRefund) || undefined,
        lines,
      }),
    );
  };

  return (
    <Shell title="New sales return" onClose={onClose} onSubmit={submit} submitLabel="Create return" busy={busy} error={error} wide>
      <label className="block text-sm">
        <span className="text-gray-700">Order (shipped or delivered)</span>
        <select className={input} value={orderId} onChange={(e) => setOrderId(e.target.value)}>
          <option value="">Choose an order…</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.orderNumber} · {o.customerName}
            </option>
          ))}
        </select>
      </label>
      {info && (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-1">Item</th>
              <th className="py-1 text-right">Shipped</th>
              <th className="py-1 text-right">Already returned</th>
              <th className="py-1 text-right">Price</th>
              <th className="py-1 text-right w-28">Return qty</th>
            </tr>
          </thead>
          <tbody>
            {info.lines.map((l) => (
              <tr key={l.orderItemId} className="border-b last:border-0">
                <td className="py-1">
                  {l.itemName}
                  {l.itemCode ? <span className="text-gray-400"> · {l.itemCode}</span> : null}
                </td>
                <td className="py-1 text-right">{l.orderedQuantity}</td>
                <td className="py-1 text-right">{l.returnedQuantity}</td>
                <td className="py-1 text-right">{money(l.unitPrice)}</td>
                <td className="py-1 text-right">
                  <input
                    type="number"
                    min={0}
                    max={l.returnableQuantity}
                    step="any"
                    disabled={!l.returnableQuantity}
                    className="w-24 px-2 py-1 border border-gray-300 rounded text-right"
                    value={qty[l.orderItemId] ?? ''}
                    onChange={(e) => setQty((q) => ({ ...q, [l.orderItemId]: e.target.value }))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="text-gray-700">Customer gets</span>
          <select className={input} value={resolution} onChange={(e) => setResolution(e.target.value as ReturnResolution)}>
            <option value="refund">Refund (credit note)</option>
            <option value="replacement">Replacement goods</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-gray-700">Reason</span>
          <select className={input} value={reasonCategory} onChange={(e) => setReasonCategory(e.target.value)}>
            {RETURN_REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm">
        <span className="text-gray-700">Details</span>
        <textarea className={input} rows={2} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} />
      </label>
      {resolution === 'refund' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-gray-700">Restocking fee</span>
            <input type="number" min={0} step="any" className={input} value={restockingFee} onChange={(e) => setRestockingFee(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="text-gray-700">Shipping refund</span>
            <input type="number" min={0} step="any" className={input} value={shippingRefund} onChange={(e) => setShippingRefund(e.target.value)} />
          </label>
        </div>
      )}
      <p className="text-sm text-gray-600">Goods value: {money(value)} (before tax)</p>
    </Shell>
  );
}

export function RejectModal({ ret, onClose, onDone }: { ret: SalesReturn; onClose: () => void; onDone: (r: SalesReturn) => void }) {
  const { busy, error, setError, run } = useAction(onDone);
  const [reason, setReason] = useState('');
  return (
    <Shell
      title="Reject return"
      subtitle={`${ret.returnNumber} · ${ret.customerName}`}
      onClose={onClose}
      onSubmit={() => (reason.trim() ? run(() => SalesReturnsService.reject(ret.id, reason.trim())) : setError('Give the reason'))}
      submitLabel="Reject"
      busy={busy}
      error={error}
    >
      <label className="block text-sm">
        <span className="text-gray-700">Reason</span>
        <textarea className={input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
    </Shell>
  );
}

export function ReceiveModal({ ret, onClose, onDone }: { ret: SalesReturn; onClose: () => void; onDone: (r: SalesReturn) => void }) {
  const { busy, error, run } = useAction(onDone);
  const [qty, setQty] = useState<Record<string, string>>(
    Object.fromEntries(ret.items.map((i) => [i.id, String(i.returnQuantity)])),
  );
  const [condition, setCondition] = useState<Record<string, string>>({});
  const [carrier, setCarrier] = useState(ret.returnCarrier ?? '');
  const [trackingNumber, setTracking] = useState(ret.returnTrackingNumber ?? '');
  return (
    <Shell
      title="Receive returned goods"
      subtitle={`${ret.returnNumber}${ret.raNumber ? ` · RA ${ret.raNumber}` : ''} · ${ret.customerName}`}
      onClose={onClose}
      onSubmit={() =>
        run(() =>
          SalesReturnsService.receive(ret.id, {
            carrier: carrier || undefined,
            trackingNumber: trackingNumber || undefined,
            lines: ret.items.map((i) => ({
              id: i.id,
              receivedQuantity: Number(qty[i.id]) || 0,
              condition: condition[i.id] || undefined,
            })),
          }),
        )
      }
      submitLabel="Record receipt"
      busy={busy}
      error={error}
      wide
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b">
            <th className="py-1">Item</th>
            <th className="py-1 text-right">Expected</th>
            <th className="py-1 text-right w-28">Received</th>
            <th className="py-1">Condition</th>
          </tr>
        </thead>
        <tbody>
          {ret.items.map((i) => (
            <tr key={i.id} className="border-b last:border-0">
              <td className="py-1">{i.productName}</td>
              <td className="py-1 text-right">{i.returnQuantity}</td>
              <td className="py-1 text-right">
                <input
                  type="number"
                  min={0}
                  max={i.returnQuantity}
                  step="any"
                  className="w-24 px-2 py-1 border border-gray-300 rounded text-right"
                  value={qty[i.id] ?? ''}
                  onChange={(e) => setQty((q) => ({ ...q, [i.id]: e.target.value }))}
                />
              </td>
              <td className="py-1">
                <input
                  className="w-full px-2 py-1 border border-gray-300 rounded"
                  placeholder="e.g. dented, sealed"
                  value={condition[i.id] ?? ''}
                  onChange={(e) => setCondition((c) => ({ ...c, [i.id]: e.target.value }))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="text-gray-700">Return carrier</span>
          <input className={input} value={carrier} onChange={(e) => setCarrier(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="text-gray-700">Tracking number</span>
          <input className={input} value={trackingNumber} onChange={(e) => setTracking(e.target.value)} />
        </label>
      </div>
    </Shell>
  );
}

export function InspectModal({ ret, onClose, onDone }: { ret: SalesReturn; onClose: () => void; onDone: (r: SalesReturn) => void }) {
  const { busy, error, run } = useAction(onDone);
  const lines = ret.items.filter((i) => i.receivedQuantity > 0);
  const [result, setResult] = useState<Record<string, 'pass' | 'fail'>>(Object.fromEntries(lines.map((i) => [i.id, 'pass'])));
  const [disposition, setDisposition] = useState<Record<string, Disposition>>(
    Object.fromEntries(lines.map((i) => [i.id, i.productId ? 'restock' : 'scrap'])),
  );
  const [notes, setNotes] = useState('');
  return (
    <Shell
      title="Inspect returned goods"
      subtitle={`${ret.returnNumber} · ${ret.customerName}`}
      onClose={onClose}
      onSubmit={() =>
        run(() =>
          SalesReturnsService.inspect(ret.id, {
            notes: notes || undefined,
            lines: lines.map((i) => ({ id: i.id, inspectionResult: result[i.id], disposition: disposition[i.id] })),
          }),
        )
      }
      submitLabel="Record inspection"
      busy={busy}
      error={error}
      wide
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b">
            <th className="py-1">Item</th>
            <th className="py-1 text-right">Received</th>
            <th className="py-1">Result</th>
            <th className="py-1">Goes to</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((i) => (
            <tr key={i.id} className="border-b last:border-0">
              <td className="py-1">
                {i.productName}
                {i.condition ? <span className="text-gray-400"> · {i.condition}</span> : null}
              </td>
              <td className="py-1 text-right">{i.receivedQuantity}</td>
              <td className="py-1">
                <select
                  className="px-2 py-1 border border-gray-300 rounded"
                  value={result[i.id]}
                  onChange={(e) => setResult((r) => ({ ...r, [i.id]: e.target.value as 'pass' | 'fail' }))}
                >
                  <option value="pass">Pass</option>
                  <option value="fail">Fail</option>
                </select>
              </td>
              <td className="py-1">
                <select
                  className="px-2 py-1 border border-gray-300 rounded"
                  value={disposition[i.id]}
                  onChange={(e) => setDisposition((d) => ({ ...d, [i.id]: e.target.value as Disposition }))}
                >
                  <option value="restock" disabled={!i.productId}>
                    Back to stock
                  </option>
                  <option value="repair">Repair</option>
                  <option value="scrap">Scrap</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="block text-sm">
        <span className="text-gray-700">Inspection notes</span>
        <textarea className={input} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
    </Shell>
  );
}

export function CompleteModal({ ret, onClose, onDone }: { ret: SalesReturn; onClose: () => void; onDone: (r: SalesReturn) => void }) {
  const { busy, error, setError, run } = useAction(onDone);
  const restock = ret.items.filter((i) => i.disposition === 'restock' && i.receivedQuantity > 0);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [warehouseId, setWarehouseId] = useState('');
  useEffect(() => {
    if (!restock.length) return;
    warehouseService
      .getAllWarehouses()
      .then((w) => setWarehouses(w.map((x) => ({ id: x.id, name: x.name, code: x.code }))))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load warehouses'));
  }, [restock.length, setError]);
  return (
    <Shell
      title="Complete return"
      subtitle={`${ret.returnNumber} · ${ret.customerName}`}
      onClose={onClose}
      onSubmit={() =>
        restock.length && !warehouseId
          ? setError('Choose the warehouse the goods go back into')
          : run(() => SalesReturnsService.complete(ret.id, warehouseId || undefined))
      }
      submitLabel={ret.resolution === 'replacement' ? 'Complete and raise replacement order' : 'Complete and raise credit note'}
      busy={busy}
      error={error}
    >
      {restock.length > 0 && (
        <label className="block text-sm">
          <span className="text-gray-700">
            Restock {restock.map((i) => `${i.receivedQuantity} × ${i.productName}`).join(', ')} into
          </span>
          <select className={input} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">Choose a warehouse…</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} · {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {ret.resolution === 'replacement' ? (
        <p className="text-sm text-gray-700">A no-charge sales order for the received goods will be raised, already approved.</p>
      ) : (
        <p className="text-sm text-gray-700">
          A draft credit note for {money(ret.totalRefundAmount, ret.currency)} plus tax goes to finance for approval and posting.
        </p>
      )}
    </Shell>
  );
}
