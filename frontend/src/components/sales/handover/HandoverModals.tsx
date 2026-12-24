'use client';

import React, { useEffect, useState } from 'react';
import { Shell } from '../DialogShell';
import { EligibleOrder, Handover, salesHandoverService } from '@/services/sales-handover.service';
import { companyCurrency } from '@/lib/currency';

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);
const money = (n: number | string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), maximumFractionDigits: 0 }).format(Number(n) || 0);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block font-medium text-gray-700 mb-1">{label}</span>
      {children}
    </label>
  );
}

/** Starts a handover for an approved order that has none yet. */
export function NewHandoverModal({ onClose, onCreated }: { onClose: () => void; onCreated: (h: Handover) => void }) {
  const [orders, setOrders] = useState<EligibleOrder[] | null>(null);
  const [orderId, setOrderId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectManager, setProjectManager] = useState('');
  const [clientRequestDate, setClientRequestDate] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    salesHandoverService
      .eligibleOrders()
      .then(setOrders)
      .catch((e) => {
        setOrders([]);
        setError(errText(e, 'Failed to load orders'));
      });
  }, []);

  const submit = async () => {
    if (!orderId) return setError('Choose the order to hand over');
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await salesHandoverService.create({
          orderId,
          projectName: projectName.trim() || undefined,
          projectManager: projectManager.trim() || undefined,
          clientRequestDate: clientRequestDate || undefined,
          notes: notes.trim() || undefined,
        }),
      );
    } catch (e) {
      setError(errText(e, 'Failed to create the handover'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title="New handover"
      subtitle="Hand an approved order to the project team"
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Create handover"
      busy={busy}
      error={error}
    >
      <div className="space-y-3">
        <Field label="Approved order *">
          <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className={input}>
            <option value="">{orders === null ? 'Loading…' : orders.length ? 'Choose an order' : 'No approved orders without a handover'}</option>
            {(orders ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} · {o.customerName} · {money(o.totalAmount)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Project name">
          <input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Defaults to customer and order number" className={input} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Proposed project manager">
            <input value={projectManager} onChange={(e) => setProjectManager(e.target.value)} className={input} />
          </Field>
          <Field label="Client's requested date">
            <input type="date" value={clientRequestDate} onChange={(e) => setClientRequestDate(e.target.value)} className={input} />
          </Field>
        </div>
        <Field label="Notes for the project team">
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
        </Field>
        <p className="text-xs text-gray-500">
          The handover starts with the standard document checklist: contract or PO, accepted quotation, BOQ, drawings,
          specifications and site contacts.
        </p>
      </div>
    </Shell>
  );
}

/** The project team accepts: the project is created and the order moves on to production. */
export function AcceptHandoverModal({
  handover,
  onClose,
  onDone,
}: {
  handover: Handover;
  onClose: () => void;
  onDone: (h: Handover) => void;
}) {
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(handover.clientRequestDate?.slice(0, 10) ?? '');
  const [projectManager, setProjectManager] = useState(handover.projectManager ?? '');
  const [projectType, setProjectType] = useState('Installation Project');
  const [location, setLocation] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!startDate || !endDate) return setError('Give the planned start and end dates');
    setBusy(true);
    setError(null);
    try {
      onDone(
        await salesHandoverService.accept(handover.id, {
          startDate,
          endDate,
          projectManager: projectManager.trim() || undefined,
          projectType: projectType.trim() || undefined,
          location: location.trim() || undefined,
          remarks: remarks.trim() || undefined,
        }),
      );
    } catch (e) {
      setError(errText(e, 'Failed to accept the handover'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title="Accept handover"
      subtitle={`${handover.handoverNumber} · ${handover.projectName}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Accept and create project"
      busy={busy}
      error={error}
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Planned start *">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={input} />
          </Field>
          <Field label="Planned end *">
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={input} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Project manager">
            <input value={projectManager} onChange={(e) => setProjectManager(e.target.value)} className={input} />
          </Field>
          <Field label="Project type">
            <input value={projectType} onChange={(e) => setProjectType(e.target.value)} className={input} />
          </Field>
        </div>
        <Field label="Site location">
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Defaults to the order's delivery city" className={input} />
        </Field>
        <Field label="Remarks">
          <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={input} />
        </Field>
        <p className="text-xs text-gray-500">
          The project is created with the order value as its budget, and the order moves to handover accepted, ready for
          production. Someone other than the person who submitted the handover must accept it.
        </p>
      </div>
    </Shell>
  );
}

/** Sends the package back to sales with what must change. */
export function RejectHandoverModal({
  handover,
  onClose,
  onDone,
}: {
  handover: Handover;
  onClose: () => void;
  onDone: (h: Handover) => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!reason.trim()) return setError('Say what is missing or must change');
    setBusy(true);
    setError(null);
    try {
      onDone(await salesHandoverService.reject(handover.id, reason.trim()));
    } catch (e) {
      setError(errText(e, 'Failed to reject the handover'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title="Send back to sales"
      subtitle={`${handover.handoverNumber} · ${handover.projectName}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Send back"
      busy={busy}
      error={error}
    >
      <Field label="What is missing or must change *">
        <textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
      </Field>
    </Shell>
  );
}
