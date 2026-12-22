'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { CLAIM_LABEL, CLAIM_TONE, fmtDate, fmtDateTime, fmtMoney, humanise, WarrantyClaim, warrantyService } from '@/services/warranty.service';
import { CLAIM_ACTION_LABEL, ClaimAction, ClaimActionDialog, claimActions } from './WarrantyDialogs';

/** One warranty claim: failure, costs against coverage, investigation, decision and history. */
export function ClaimDetail({ id }: { id: string }) {
  const [c, setC] = useState<WarrantyClaim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<ClaimAction | null>(null);
  const load = useCallback(() => {
    warrantyService.claim(id).then(setC).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);
  if (!c) return <p className="p-4 text-gray-500">{error ?? 'Loading…'}</p>;
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-gray-500">{k}</span><span className="text-right">{v ?? '-'}</span></div>
  );
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <Link href="/after-sales-service/warranties/claims" className="text-sm text-blue-600 inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" /> Claims</Link>
          <h1 className="text-2xl font-bold">{c.claimNumber}</h1>
          <span className={`px-2 py-0.5 rounded text-xs ${CLAIM_TONE[c.status]}`}>{CLAIM_LABEL[c.status]}</span>
        </div>
        <div className="flex gap-2 items-start">
          {claimActions(c).map((a, i) => (
            <button key={a} onClick={() => setAction(a)} className={`px-3 py-2 text-sm rounded-lg ${i === 0 ? 'bg-blue-600 text-white' : 'border bg-white'}`}>{CLAIM_ACTION_LABEL[a]}</button>
          ))}
          <button onClick={() => window.print()} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Printer className="h-4 w-4" /> Print</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Warranty</h2>
          {row('Warranty', c.warranty ? <Link className="text-blue-600" href={`/after-sales-service/warranties/view/${c.warrantyId}`}>{c.warrantyNumber}</Link> : c.warrantyNumber)}
          {row('Customer', c.customerName)}
          {row('Product', c.productName)}
          {row('Serial', c.serialNumber)}
          {c.warranty && row('Coverage', humanise(c.warranty.coverageType))}
          {c.warranty && row('Covered until', fmtDate(c.warranty.coverEnd))}
          {c.warranty && c.warranty.amountLeft != null && row('Cap left', fmtMoney(c.warranty.amountLeft))}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Failure</h2>
          {row('Failed on', fmtDate(c.failureDate))}
          {row('Filed', fmtDate(c.claimDate))}
          {row('Defect', c.defectType)}
          <p className="text-sm mt-2">{c.issueDescription}</p>
          {row('Root cause', c.rootCause)}
          {row('Manufacturer defect', c.isManufacturerDefect == null ? '-' : c.isManufacturerDefect ? 'Yes' : 'No')}
          {c.investigationNotes && <p className="text-sm text-gray-600 mt-1">{c.investigationNotes}</p>}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Value</h2>
          {row('Parts', fmtMoney(c.partsCost))}
          {row('Labour', fmtMoney(c.laborCost))}
          {row('Other', fmtMoney(c.otherCosts))}
          {row('Claimed', <b>{fmtMoney(c.totalClaimValue)}</b>)}
          {row('Covered', fmtMoney(c.coveredAmount))}
          {row('Approved', <b>{fmtMoney(c.approvedAmount)}</b>)}
          {c.approvedBy && row('Approved by', `${c.approvedBy}, ${fmtDate(c.approvedAt)}`)}
          {c.rejectionReason && row('Rejected', c.rejectionReason)}
          {c.resolution && row('Resolution', `${humanise(c.resolutionType)}: ${c.resolution}`)}
        </div>
      </div>
      {c.partsReplaced && (c.partsReplaced ?? []).length > 0 && (
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Parts</h2>
          <table className="min-w-full text-sm"><tbody>
            {(c.partsReplaced ?? []).map((p, i) => (
              <tr key={i} className="border-t"><td className="py-1">{p.partNumber ?? '-'}</td><td>{p.description}</td><td>{p.quantity}</td><td>{fmtMoney(p.unitPrice)}</td></tr>
            ))}
          </tbody></table>
        </div>
      )}
      <div className="bg-white border rounded-lg p-4">
        <h2 className="font-semibold mb-2">History</h2>
        <ol className="space-y-1 text-sm">
          {[...c.timeline].reverse().map((e, i) => (
            <li key={i} className="flex gap-3"><span className="text-gray-500 w-32 shrink-0">{fmtDateTime(e.at)}</span><span className="capitalize w-28 shrink-0">{humanise(e.action)}</span><span>{e.note}</span><span className="ml-auto text-gray-400">{e.by}</span></li>
          ))}
        </ol>
      </div>
      {action && (
        <ClaimActionDialog
          action={action}
          claim={c}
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
