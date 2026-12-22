'use client';

import { dateText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import {
  CLAIM_RESOLUTIONS,
  COVERAGE_HINT,
  fmtMoney,
  humanise,
  isoDay,
  Warranty,
  WarrantyClaim,
  warrantyService,
} from '@/services/warranty.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

export type WarrantyAction = 'claim' | 'extend' | 'transfer' | 'void';
export const WARRANTY_ACTION_LABEL: Record<WarrantyAction, string> = {
  claim: 'File claim',
  extend: 'Extend',
  transfer: 'Transfer',
  void: 'Void',
};
export function warrantyActions(w: Warranty): WarrantyAction[] {
  if (w.state === 'void') return [];
  if (w.state === 'expired') return ['extend'];
  return ['claim', 'extend', 'transfer', 'void'];
}

/** Claim / extend / transfer / void on a warranty. */
export function WarrantyActionDialog({
  action,
  warranty,
  onClose,
  onDone,
}: {
  action: WarrantyAction;
  warranty: Warranty;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState('');
  const [failureDate, setFailureDate] = useState(isoDay());
  const [defect, setDefect] = useState('');
  const [labor, setLabor] = useState('');
  const [other, setOther] = useState('');
  const [parts, setParts] = useState<Array<{ partNumber: string; description: string; quantity: string; unitPrice: string }>>([]);
  const [months, setMonths] = useState('12');
  const [cost, setCost] = useState('');
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (action === 'transfer') customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, [action]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (action === 'claim') {
        if (text.trim().length < 3) throw new Error('Describe the failure');
        await warrantyService.createClaim(warranty.id, {
          issueDescription: text.trim(),
          failureDate,
          defectType: defect.trim() || undefined,
          laborCost: labor ? Number(labor) : undefined,
          otherCosts: other ? Number(other) : undefined,
          partsReplaced: parts
            .filter((p) => (p.description ?? '').trim())
            .map((p) => ({ partNumber: (p.partNumber ?? '').trim() || undefined, description: (p.description ?? '').trim(), quantity: Number(p.quantity) || 1, unitPrice: Number(p.unitPrice) || 0 })),
        });
      } else if (action === 'extend') {
        await warrantyService.extend(warranty.id, { months: Number(months), cost: cost ? Number(cost) : undefined, note: text.trim() || undefined });
      } else if (action === 'transfer') {
        if (text.trim().length < 3) throw new Error('Give the reason');
        await warrantyService.transfer(warranty.id, { customerId: customerId || undefined, customerName: customerId ? undefined : customerName.trim(), reason: text.trim() });
      } else {
        if (text.trim().length < 3) throw new Error('Give the reason');
        await warrantyService.void(warranty.id, text.trim());
      }
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={`${WARRANTY_ACTION_LABEL[action]}: ${warranty.warrantyNumber}`}
      subtitle={`${warranty.productName} · ${warranty.serialNumber} · ${warranty.customerName}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={WARRANTY_ACTION_LABEL[action]}
      busy={busy}
      error={error}
      wide={action === 'claim'}
    >
      {action === 'claim' && (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">
            Covered: {COVERAGE_HINT[warranty.coverageType] ?? humanise(warranty.coverageType)} until {dateText(warranty.coverEnd, 'en-IN')}
            {warranty.claimsLeft != null && ` · ${warranty.claimsLeft} claim(s) left`}
            {warranty.amountLeft != null && ` · ${fmtMoney(warranty.amountLeft)} left`}
          </p>
          <label className="text-sm block">Failure<textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Failure date<input type="date" className={input} value={failureDate} onChange={(e) => setFailureDate(e.target.value)} /></label>
            <label className="text-sm">Defect type<input className={input} value={defect} onChange={(e) => setDefect(e.target.value)} placeholder="electrical, mechanical…" /></label>
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm font-medium">Parts</span>
              <button type="button" onClick={() => setParts((p) => [...p, { partNumber: '', description: '', quantity: '1', unitPrice: '0' }])} className="text-xs text-blue-600 inline-flex items-center gap-1">
                <Plus className="h-3 w-3" /> Add part
              </button>
            </div>
            {parts.map((p, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 mb-1">
                <input className={`${input} col-span-3`} placeholder="Part no." value={p.partNumber} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, partNumber: e.target.value } : x)))} />
                <input className={`${input} col-span-5`} placeholder="Description" value={p.description} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                <input className={`${input} col-span-1`} type="number" placeholder="Qty" value={p.quantity} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
                <input className={`${input} col-span-2`} type="number" placeholder="Unit price" value={p.unitPrice} onChange={(e) => setParts((a) => a.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))} />
                <button type="button" aria-label="Remove part" onClick={() => setParts((a) => a.filter((_, j) => j !== i))} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Labour cost<input type="number" className={input} value={labor} onChange={(e) => setLabor(e.target.value)} /></label>
            <label className="text-sm">Other costs<input type="number" className={input} value={other} onChange={(e) => setOther(e.target.value)} /></label>
          </div>
        </div>
      )}
      {action === 'extend' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Months<input type="number" min={1} max={120} className={input} value={months} onChange={(e) => setMonths(e.target.value)} /></label>
          <label className="text-sm">Extension price<input type="number" className={input} value={cost} onChange={(e) => setCost(e.target.value)} /></label>
          <label className="text-sm col-span-2">Note<input className={input} value={text} onChange={(e) => setText(e.target.value)} /></label>
        </div>
      )}
      {action === 'transfer' && (
        <div className="space-y-3">
          <label className="text-sm block">
            New owner
            <select className={input} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Not in CRM</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.customerName}</option>
              ))}
            </select>
          </label>
          {!customerId && <label className="text-sm block">New owner name<input className={input} value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></label>}
          <label className="text-sm block">Reason<input className={input} value={text} onChange={(e) => setText(e.target.value)} /></label>
        </div>
      )}
      {action === 'void' && <label className="text-sm block">Reason<textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>}
    </Shell>
  );
}

export type ClaimAction = 'review' | 'approve' | 'reject' | 'close';
export const CLAIM_ACTION_LABEL: Record<ClaimAction, string> = {
  review: 'Review',
  approve: 'Approve',
  reject: 'Reject',
  close: 'Close',
};
export function claimActions(c: WarrantyClaim): ClaimAction[] {
  if (c.status === 'submitted' || c.status === 'under_review') return ['review', 'approve', 'reject'];
  if (c.status === 'approved') return ['close'];
  return [];
}

/** Review / approve / reject / close a warranty claim. */
export function ClaimActionDialog({ action, claim, onClose, onDone }: { action: ClaimAction; claim: WarrantyClaim; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState('');
  const [rootCause, setRootCause] = useState(claim.rootCause ?? '');
  const [mfg, setMfg] = useState(claim.isManufacturerDefect ?? false);
  const [amount, setAmount] = useState(claim.coveredAmount ?? '');
  const [resolutionType, setResolutionType] = useState('repair');
  const [vendorNo, setVendorNo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (action === 'review') await warrantyService.review(claim.id, { investigationNotes: text.trim() || undefined, rootCause: rootCause.trim() || undefined, isManufacturerDefect: mfg });
      else if (action === 'approve') await warrantyService.approve(claim.id, { approvedAmount: amount === '' ? undefined : Number(amount), notes: text.trim() || undefined });
      else if (action === 'reject') {
        if (text.trim().length < 3) throw new Error('Give the reason');
        await warrantyService.reject(claim.id, text.trim());
      } else {
        if (text.trim().length < 3) throw new Error('Describe the resolution');
        await warrantyService.close(claim.id, { resolutionType, resolution: text.trim(), vendorClaimNumber: vendorNo.trim() || undefined });
      }
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={`${CLAIM_ACTION_LABEL[action]}: ${claim.claimNumber}`} subtitle={`${claim.customerName} · claimed ${fmtMoney(claim.totalClaimValue)}, covered ${fmtMoney(claim.coveredAmount)}`} onClose={onClose} onSubmit={submit} submitLabel={CLAIM_ACTION_LABEL[action]} busy={busy} error={error}>
      {action === 'review' && (
        <>
          <label className="text-sm block">Root cause<input className={input} value={rootCause} onChange={(e) => setRootCause(e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mfg} onChange={(e) => setMfg(e.target.checked)} /> Manufacturer defect</label>
        </>
      )}
      {action === 'approve' && <label className="text-sm block">Approved amount (up to the covered amount and the cap left)<input type="number" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>}
      {action === 'close' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Resolution
            <select className={input} value={resolutionType} onChange={(e) => setResolutionType(e.target.value)}>
              {CLAIM_RESOLUTIONS.map((r) => (
                <option key={r} value={r}>{humanise(r)}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">Supplier claim no.<input className={input} value={vendorNo} onChange={(e) => setVendorNo(e.target.value)} /></label>
        </div>
      )}
      <label className="text-sm block">
        {action === 'review' ? 'Investigation notes' : action === 'reject' ? 'Reason' : action === 'close' ? 'What was done' : 'Notes'}
        <textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
    </Shell>
  );
}
