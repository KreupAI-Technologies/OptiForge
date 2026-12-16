'use client';

import React, { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { contractService, ServiceContract } from '@/services/service-contract.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

export type ContractAction = 'activate' | 'suspend' | 'resume' | 'terminate' | 'renew' | 'payment' | 'delete';
export const CONTRACT_ACTION_LABEL: Record<ContractAction, string> = {
  activate: 'Activate',
  suspend: 'Suspend',
  resume: 'Resume',
  terminate: 'Terminate',
  renew: 'Renew',
  payment: 'Record payment',
  delete: 'Delete draft',
};
export const CONTRACT_INSTANT: ContractAction[] = ['activate', 'resume'];

export function contractActions(c: ServiceContract): ContractAction[] {
  switch (c.status) {
    case 'draft':
      return ['activate', 'delete'];
    case 'active':
      return c.renewedToId ? ['payment', 'suspend', 'terminate'] : ['renew', 'payment', 'suspend', 'terminate'];
    case 'suspended':
      return ['resume', 'renew', 'payment', 'terminate'];
    default:
      return c.outstanding > 0 ? ['payment'] : [];
  }
}

export function runContractInstant(c: ServiceContract, a: ContractAction) {
  return a === 'activate' ? contractService.activate(c.id) : contractService.resume(c.id);
}

/** Suspend / terminate / renew / payment / delete on a service contract. */
export function ContractActionDialog({
  action,
  contract,
  onClose,
  onDone,
}: {
  action: ContractAction;
  contract: ServiceContract;
  onClose: () => void;
  onDone: (c: ServiceContract | null) => void;
}) {
  const [text, setText] = useState('');
  const [pct, setPct] = useState('');
  const [months, setMonths] = useState(String(contract.durationMonths));
  const [visits, setVisits] = useState(contract.visitsIncluded != null ? String(contract.visitsIncluded) : '');
  const [amount, setAmount] = useState(String(contract.outstanding || ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      let out: ServiceContract | null = null;
      if (action === 'renew') {
        out = await contractService.renew(contract.id, {
          priceChangePercent: pct ? Number(pct) : undefined,
          durationMonths: months ? Number(months) : undefined,
          visitsIncluded: visits ? Number(visits) : undefined,
        });
      } else if (action === 'payment') {
        if (!(Number(amount) > 0)) throw new Error('Enter the amount');
        out = await contractService.recordPayment(contract.id, { amount: Number(amount), reference: text.trim() || undefined });
      } else if (action === 'delete') {
        await contractService.remove(contract.id);
      } else {
        if (text.trim().length < 3) throw new Error('Give the reason');
        out = action === 'suspend' ? await contractService.suspend(contract.id, text.trim()) : await contractService.terminate(contract.id, text.trim());
      }
      onDone(out);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={`${CONTRACT_ACTION_LABEL[action]}: ${contract.contractNumber}`} subtitle={contract.customerName} onClose={onClose} onSubmit={submit} submitLabel={CONTRACT_ACTION_LABEL[action]} busy={busy} error={error}>
      {action === 'renew' && (
        <div className="grid grid-cols-3 gap-3">
          <label className="text-sm">Price change %<input type="number" className={input} value={pct} onChange={(e) => setPct(e.target.value)} placeholder="0" /></label>
          <label className="text-sm">Months<input type="number" className={input} value={months} onChange={(e) => setMonths(e.target.value)} /></label>
          <label className="text-sm">Visits<input type="number" className={input} value={visits} onChange={(e) => setVisits(e.target.value)} placeholder="unlimited" /></label>
          <p className="col-span-3 text-xs text-gray-500">The next period is created as a draft starting the day after this one ends; activating it marks this contract renewed.</p>
        </div>
      )}
      {action === 'payment' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Amount<input type="number" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="text-sm">Reference<input className={input} value={text} onChange={(e) => setText(e.target.value)} /></label>
        </div>
      )}
      {(action === 'suspend' || action === 'terminate') && (
        <label className="text-sm block">Reason<textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
      )}
      {action === 'delete' && <p className="text-sm">Delete this draft contract?</p>}
    </Shell>
  );
}
