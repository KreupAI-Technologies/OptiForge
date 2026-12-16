'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Edit, Printer } from 'lucide-react';
import { CONTRACT_STATE_LABEL, CONTRACT_STATE_TONE, contractService, ServiceContract } from '@/services/service-contract.service';
import { fmtDate, fmtDateTime, fmtMoney, humanise } from '@/services/warranty.service';
import {
  CONTRACT_ACTION_LABEL,
  CONTRACT_INSTANT,
  ContractAction,
  ContractActionDialog,
  contractActions,
  runContractInstant,
} from './ContractDialogs';

/** One service contract: terms, period, visits, money, renewal chain and history. */
export function ContractDetail({ id, initialAction }: { id: string; initialAction?: ContractAction }) {
  const router = useRouter();
  const [c, setC] = useState<ServiceContract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<ContractAction | null>(initialAction ?? null);
  const load = useCallback(() => {
    contractService.get(id).then(setC).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);
  if (!c) return <p className="p-4 text-gray-500">{error ?? 'Loading…'}</p>;
  const act = async (a: ContractAction) => {
    if (!CONTRACT_INSTANT.includes(a)) return setAction(a);
    try {
      setError(null);
      await runContractInstant(c, a);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-gray-500">{k}</span><span className="text-right">{v ?? '-'}</span></div>
  );
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <Link href="/after-sales-service/service-contracts" className="text-sm text-blue-600 inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" /> Contracts</Link>
          <h1 className="text-2xl font-bold">{c.contractNumber}</h1>
          <span className={`px-2 py-0.5 rounded text-xs ${CONTRACT_STATE_TONE[c.state]}`}>{CONTRACT_STATE_LABEL[c.state]}</span>
          {c.statusReason && <span className="ml-2 text-sm text-gray-600">{c.statusReason}</span>}
        </div>
        <div className="flex flex-wrap gap-2 items-start">
          {contractActions(c).map((a, i) => (
            <button key={a} onClick={() => act(a)} className={`px-3 py-2 text-sm rounded-lg ${i === 0 ? 'bg-blue-600 text-white' : 'border bg-white'}`}>{CONTRACT_ACTION_LABEL[a]}</button>
          ))}
          {['draft', 'active', 'suspended'].includes(c.status) && (
            <Link href={`/after-sales-service/service-contracts/edit/${c.id}`} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Edit className="h-4 w-4" /> Edit</Link>
          )}
          <button onClick={() => window.print()} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Printer className="h-4 w-4" /> Print</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Customer</h2>
          {row('Customer', c.customerName)}
          {row('Contact', c.customerContact)}
          {row('Phone', c.customerPhone)}
          {row('Email', c.customerEmail)}
          {row('Billing address', c.billingAddress)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Cover</h2>
          {row('Type', humanise(c.contractType).toUpperCase())}
          {row('Coverage', `${humanise(c.coverageType)} (${[c.covers.labor && 'labour', c.covers.parts && 'parts'].filter(Boolean).join(' + ') || 'planned visits'})`)}
          {row('Period', `${fmtDate(c.startDate)} - ${fmtDate(c.endDate)}`)}
          {row('Days left', c.daysLeft)}
          {row('Visits', `${c.visitsUsed} used${c.visitsIncluded != null ? ` of ${c.visitsIncluded}` : ' (unlimited)'}`)}
          {row('Response / resolution', `${c.responseTimeHours ?? '-'} h / ${c.resolutionTimeHours ?? '-'} h`)}
          {row('Auto-renewal', c.autoRenewal ? 'Yes' : 'No')}
          {c.renewedFromId && row('Renewal of', <Link className="text-blue-600" href={`/after-sales-service/service-contracts/view/${c.renewedFromId}`}>previous period</Link>)}
          {c.renewedToId && row('Renewed by', <Link className="text-blue-600" href={`/after-sales-service/service-contracts/view/${c.renewedToId}`}>next period</Link>)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Money</h2>
          {row('Value', fmtMoney(c.contractValue))}
          {row('Tax', fmtMoney(c.taxAmount))}
          {row('Total', <b>{fmtMoney(c.totalAmount)}</b>)}
          {row('Billing', humanise(c.billingFrequency))}
          {row('Payment terms', c.paymentTerms)}
          {row('Paid', fmtMoney(c.amountPaid))}
          {row('Outstanding', <span className={c.outstanding > 0 ? 'text-red-600' : ''}>{fmtMoney(c.outstanding)}</span>)}
          {c.approvedBy && row('Activated by', `${c.approvedBy}, ${fmtDate(c.approvedAt)}`)}
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white border rounded-lg p-4 text-sm"><h2 className="font-semibold mb-2">Inclusions</h2><ul className="list-disc ml-5">{(c.inclusions ?? []).map((x) => <li key={x}>{x}</li>)}</ul></div>
        <div className="bg-white border rounded-lg p-4 text-sm"><h2 className="font-semibold mb-2">Exclusions</h2><ul className="list-disc ml-5">{(c.exclusions ?? []).map((x) => <li key={x}>{x}</li>)}</ul></div>
      </div>
      {c.termsAndConditions && <div className="bg-white border rounded-lg p-4 text-sm whitespace-pre-wrap"><h2 className="font-semibold mb-2">Terms</h2>{c.termsAndConditions}</div>}
      <div className="bg-white border rounded-lg p-4">
        <h2 className="font-semibold mb-2">History</h2>
        <ol className="space-y-1 text-sm">
          {[...c.timeline].reverse().map((e, i) => (
            <li key={i} className="flex gap-3"><span className="text-gray-500 w-32 shrink-0">{fmtDateTime(e.at)}</span><span className="capitalize w-32 shrink-0">{humanise(e.action)}</span><span>{e.note}</span><span className="ml-auto text-gray-400">{e.by}</span></li>
          ))}
        </ol>
      </div>
      {action && (
        <ContractActionDialog
          action={action}
          contract={c}
          onClose={() => setAction(null)}
          onDone={(out) => {
            setAction(null);
            if (action === 'delete') router.push('/after-sales-service/service-contracts');
            else if (action === 'renew' && out) router.push(`/after-sales-service/service-contracts/view/${out.id}`);
            else load();
          }}
        />
      )}
    </div>
  );
}
