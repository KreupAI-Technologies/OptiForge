'use client';

import React, { useEffect, useState } from 'react';
import { Shell } from '../DialogShell';
import {
  DeliverableLine,
  DeliverableOrder,
  DeliveryNote,
  deliveryNoteService,
} from '@/services/delivery-note.service';
import { warehouseService } from '@/services/warehouse.service';

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);

/** Raises a draft delivery note for an order, line by line, from a warehouse. */
export function NewDeliveryNoteModal({ onClose, onCreated }: { onClose: () => void; onCreated: (n: DeliveryNote) => void }) {
  const [orders, setOrders] = useState<DeliverableOrder[] | null>(null);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [orderId, setOrderId] = useState('');
  const [lines, setLines] = useState<DeliverableLine[]>([]);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [warehouseId, setWarehouseId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    deliveryNoteService.deliverableOrders().then(setOrders).catch((e) => {
      setOrders([]);
      setError(errText(e, 'Failed to load orders'));
    });
    warehouseService
      .getAllWarehouses()
      .then((w) => setWarehouses(w.map((x) => ({ id: x.id, name: x.name, code: x.code }))))
      .catch((e) => setError(errText(e, 'Could not load warehouses')));
  }, []);

  useEffect(() => {
    setLines([]);
    setQty({});
    if (!orderId) return;
    deliveryNoteService
      .deliverable(orderId)
      .then((d) => {
        setLines(d.lines);
        setQty(Object.fromEntries((d.lines ?? []).map((l) => [l.orderItemId, l.remainingQuantity > 0 ? String(l.remainingQuantity) : '0'])));
      })
      .catch((e) => setError(errText(e, 'Failed to load the order lines')));
  }, [orderId]);

  const submit = async () => {
    if (!orderId) return setError('Choose the order');
    if (!warehouseId) return setError('Choose the warehouse the goods leave from');
    const chosen = lines
      .map((l) => ({ orderItemId: l.orderItemId, quantity: Number(qty[l.orderItemId]) || 0 }))
      .filter((l) => l.quantity > 0);
    if (!chosen.length) return setError('Enter a quantity on at least one line');
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await deliveryNoteService.create({
          orderId,
          warehouseId,
          lines: chosen,
          deliveryDate: deliveryDate || undefined,
          carrier: carrier.trim() || undefined,
          trackingNumber: trackingNumber.trim() || undefined,
          vehicleNumber: vehicleNumber.trim() || undefined,
          driverName: driverName.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      );
    } catch (e) {
      setError(errText(e, 'Failed to create the delivery note'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="New delivery note" subtitle="Goods leaving the warehouse for a sales order" onClose={onClose} onSubmit={submit} submitLabel="Save draft" busy={busy} error={error} wide>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Order *</span>
            <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className={input}>
              <option value="">{orders === null ? 'Loading…' : orders.length ? 'Choose an order' : 'No orders with goods to deliver'}</option>
              {(orders ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderNumber} · {o.customerName}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">From warehouse *</span>
            <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={input}>
              <option value="">Choose a warehouse</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code ? `${w.code} · ` : ''}
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {lines.length > 0 && (
          <table className="w-full text-sm border">
            <thead className="bg-gray-50 text-xs text-gray-600">
              <tr>
                <th className="text-left px-2 py-1">Item</th>
                <th className="text-right px-2 py-1">Ordered</th>
                <th className="text-right px-2 py-1">Delivered</th>
                <th className="text-right px-2 py-1">Left</th>
                <th className="text-right px-2 py-1 w-28">Deliver now</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {lines.map((l) => (
                <tr key={l.orderItemId}>
                  <td className="px-2 py-1">
                    {l.itemName}
                    <span className="block text-xs text-gray-500">
                      {l.itemCode}
                      {!l.stocked && ' · not a stocked item, no stock movement'}
                      {l.inDraftNotes > 0 && ` · ${l.inDraftNotes} in other drafts`}
                    </span>
                  </td>
                  <td className="px-2 py-1 text-right">{l.orderedQuantity}</td>
                  <td className="px-2 py-1 text-right">{l.deliveredQuantity}</td>
                  <td className="px-2 py-1 text-right">{l.remainingQuantity}</td>
                  <td className="px-2 py-1">
                    <input
                      type="number"
                      min={0}
                      max={l.remainingQuantity}
                      step="any"
                      value={qty[l.orderItemId] ?? ''}
                      onChange={(e) => setQty((q) => ({ ...q, [l.orderItemId]: e.target.value }))}
                      className="w-full px-2 py-1 border border-gray-300 rounded text-right"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="grid grid-cols-3 gap-3">
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Delivery date</span>
            <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Carrier</span>
            <input value={carrier} onChange={(e) => setCarrier(e.target.value)} className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Tracking / LR number</span>
            <input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Vehicle number</span>
            <input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Driver</span>
            <input value={driverName} onChange={(e) => setDriverName(e.target.value)} className={input} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Notes</span>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
        </label>
      </div>
    </Shell>
  );
}

/** The customer signed for the goods, or reported a problem. */
export function ReceiptModal({
  note,
  kind,
  onClose,
  onDone,
}: {
  note: DeliveryNote;
  kind: 'acknowledge' | 'dispute';
  onClose: () => void;
  onDone: (n: DeliveryNote) => void;
}) {
  const [receivedBy, setReceivedBy] = useState(note.contactPerson ?? '');
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (kind === 'acknowledge') {
        if (!receivedBy.trim()) throw new Error('Who received the goods?');
        onDone(await deliveryNoteService.acknowledge(note.id, { receivedBy: receivedBy.trim(), receivedDate }));
      } else {
        if (!reason.trim()) throw new Error('Describe what the customer reported');
        onDone(await deliveryNoteService.dispute(note.id, reason.trim()));
      }
    } catch (e) {
      setError(errText(e, 'That step failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={kind === 'acknowledge' ? 'Customer received the goods' : 'Customer reported a problem'}
      subtitle={`${note.deliveryNoteNumber} · ${note.customerName}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={kind === 'acknowledge' ? 'Record receipt' : 'Record dispute'}
      busy={busy}
      error={error}
    >
      {kind === 'acknowledge' ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Received by *</span>
            <input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Date received</span>
            <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className={input} />
          </label>
        </div>
      ) : (
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">What the customer reported *</span>
          <textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
          <span className="block text-xs text-gray-500 mt-1">To take goods back or credit the customer, raise a sales return for the order.</span>
        </label>
      )}
    </Shell>
  );
}
