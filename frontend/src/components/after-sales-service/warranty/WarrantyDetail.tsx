'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Edit, Printer } from 'lucide-react';
import {
  CLAIM_LABEL,
  CLAIM_TONE,
  COVERAGE_HINT,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  humanise,
  Warranty,
  WARRANTY_STATE_LABEL,
  WARRANTY_STATE_TONE,
  warrantyService,
} from '@/services/warranty.service';
import { WARRANTY_ACTION_LABEL, WarrantyAction, WarrantyActionDialog, warrantyActions } from './WarrantyDialogs';

/** One warranty: period, coverage and allowance, its claims and history. */
export function WarrantyDetail({ id, initialAction }: { id: string; initialAction?: WarrantyAction }) {
  const [w, setW] = useState<Warranty | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<WarrantyAction | null>(initialAction ?? null);
  const load = useCallback(() => {
    warrantyService.get(id).then(setW).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);
  if (!w) return <p className="p-4 text-gray-500">{error ?? 'Loading…'}</p>;
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-gray-500">{k}</span>
      <span className="text-right">{v ?? '-'}</span>
    </div>
  );
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <Link href="/after-sales-service/warranties" className="text-sm text-blue-600 inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" /> Warranties</Link>
          <h1 className="text-2xl font-bold">{w.warrantyNumber}</h1>
          <span className={`px-2 py-0.5 rounded text-xs ${WARRANTY_STATE_TONE[w.state]}`}>{WARRANTY_STATE_LABEL[w.state]}</span>
        </div>
        <div className="flex flex-wrap gap-2 items-start">
          {warrantyActions(w).map((a, i) => (
            <button key={a} onClick={() => setAction(a)} className={`px-3 py-2 text-sm rounded-lg ${i === 0 ? 'bg-blue-600 text-white' : 'border bg-white'}`}>{WARRANTY_ACTION_LABEL[a]}</button>
          ))}
          {w.state !== 'void' && (
            <Link href={`/after-sales-service/warranties/edit/${w.id}`} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Edit className="h-4 w-4" /> Edit</Link>
          )}
          <button onClick={() => window.print()} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Printer className="h-4 w-4" /> Print</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Product</h2>
          {row('Product', w.productName)}
          {row('Code', w.productCode)}
          {row('Serial', w.serialNumber)}
          {row('Purchased', fmtDate(w.purchaseDate))}
          {row('Invoice', w.purchaseInvoice)}
          {row('Dealer', w.dealerName)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Customer</h2>
          {row('Customer', w.customerName)}
          {row('Contact', w.customerContact)}
          {row('Phone', w.customerPhone)}
          {row('Email', w.customerEmail)}
          {w.isTransferred && row('Transferred from', `${w.transferredFrom} on ${fmtDate(w.transferDate)}`)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Cover</h2>
          {row('Type', <span className="capitalize">{w.warrantyTypeName}</span>)}
          {row('Coverage', `${humanise(w.coverageType)} (${COVERAGE_HINT[w.coverageType] ?? ''})`)}
          {row('Period', `${fmtDate(w.warrantyStartDate)} - ${fmtDate(w.warrantyEndDate)}`)}
          {w.extendedWarrantyEnd && row('Extended to', `${fmtDate(w.extendedWarrantyEnd)} (${fmtMoney(w.extensionCost)})`)}
          {row('Days left', w.daysLeft)}
          {row('Claims', `${w.claimsUsed}${w.maxClaimsAllowed != null ? ` of ${w.maxClaimsAllowed}` : ''}`)}
          {row('Claimed value', `${fmtMoney(w.amountClaimed)}${w.maxClaimAmount != null ? ` of ${fmtMoney(w.maxClaimAmount)}` : ''}`)}
          {w.voidReason && row('Void', w.voidReason)}
        </div>
      </div>
      {w.exclusions && (w.exclusions ?? []).length > 0 && <p className="text-sm bg-white border rounded-lg p-3"><b>Exclusions:</b> {(w.exclusions ?? []).join(', ')}</p>}
      <div className="bg-white border rounded-lg">
        <h2 className="font-semibold px-4 py-3 border-b">Claims</h2>
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr><th className="px-3 py-2">Claim</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Failure</th><th className="px-3 py-2">Claimed</th><th className="px-3 py-2">Approved</th><th className="px-3 py-2">Status</th></tr>
          </thead>
          <tbody>
            {(w.claims ?? []).length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-500">No claims.</td></tr>}
            {(w.claims ?? []).map((c) => (
              <tr key={c.id} className="border-t">
                <td className="px-3 py-2"><Link className="text-blue-600" href={`/after-sales-service/warranties/claims/${c.id}`}>{c.claimNumber}</Link></td>
                <td className="px-3 py-2">{fmtDate(c.claimDate)}</td>
                <td className="px-3 py-2">{c.issueDescription}</td>
                <td className="px-3 py-2">{fmtMoney(c.totalClaimValue)}</td>
                <td className="px-3 py-2">{fmtMoney(c.approvedAmount)}</td>
                <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded text-xs ${CLAIM_TONE[c.status]}`}>{CLAIM_LABEL[c.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bg-white border rounded-lg p-4">
        <h2 className="font-semibold mb-2">History</h2>
        <ol className="space-y-1 text-sm">
          {[...w.timeline].reverse().map((e, i) => (
            <li key={i} className="flex gap-3"><span className="text-gray-500 w-32 shrink-0">{fmtDateTime(e.at)}</span><span className="capitalize w-32 shrink-0">{humanise(e.action)}</span><span>{e.note}</span><span className="ml-auto text-gray-400">{e.by}</span></li>
          ))}
        </ol>
      </div>
      {action && (
        <WarrantyActionDialog
          action={action}
          warranty={w}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            load();
          }}
        />
      )}
    </div>
  );
}
