'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileSignature, RefreshCw } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Offer, OfferStatus, recruitmentService as api } from '@/services/hr-recruitment.service';
import { Badge, ReasonDialog, RecruitmentTabs, day, errText, input, money, useAction } from './ui';

const STATUSES: OfferStatus[] = ['Draft', 'Sent', 'Accepted', 'Declined', 'Withdrawn', 'Expired'];

/** HR > Recruitment > Offers: release drafts, record the candidate's answer. */
export default function OffersBoard() {
  const [rows, setRows] = useState<Offer[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<{ kind: 'decline' | 'withdraw'; o: Offer } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.offers());
    } finally {
      setLoading(false);
    }
  }, []);
  const { busy, error, setError, run } = useAction(load);
  useEffect(() => {
    load().catch((e) => setError(errText(e)));
  }, [load, setError]);
  const shown = useMemo(() => rows.filter((o) => !status || o.status === status), [rows, status]);

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><FileSignature className="h-6 w-6 text-blue-600" /> Offers</h1>
          <p className="text-sm text-gray-500">A draft offer is released by someone other than its author. Accepted offers are hired from the candidate.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => load()} className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh</button>
          <button
            onClick={() => exportToCsv('offers', shown.map((o) => ({
              Number: o.offerNumber, Candidate: o.candidateName ?? '', Position: o.positionTitle, CTC: o.annualCtc ?? '',
              Joining: day(o.joiningDate), 'Valid until': day(o.expiryDate), Status: o.status,
            })))}
            className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>
      <RecruitmentTabs />
      <select className={`${input} w-48`} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {STATUSES.map((s) => <option key={s}>{s}</option>)}
      </select>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Offer</th>
              <th className="px-3 py-2">Candidate</th>
              <th className="px-3 py-2">Annual CTC</th>
              <th className="px-3 py-2">Joining</th>
              <th className="px-3 py-2">Valid until</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && !rows.length ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
            ) : !shown.length ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No offers. Make one from a candidate at the interview stage.</td></tr>
            ) : (
              shown.map((o) => (
                <tr key={o.id} className="align-top">
                  <td className="px-3 py-2"><p className="font-medium">{o.offerNumber}</p><p className="text-xs text-gray-500">{o.positionTitle} · {o.employmentType}</p></td>
                  <td className="px-3 py-2">{o.candidateName}<p className="text-xs text-gray-500">{o.candidateEmail}</p></td>
                  <td className="px-3 py-2">{money(o.annualCtc)}{o.joiningBonus ? <p className="text-xs text-gray-500">+ {money(o.joiningBonus)} bonus</p> : null}</td>
                  <td className="px-3 py-2">{day(o.joiningDate)}</td>
                  <td className="px-3 py-2">{day(o.expiryDate)}</td>
                  <td className="px-3 py-2">
                    <Badge value={o.status} />
                    {o.sentBy && <p className="text-xs text-gray-500 mt-1">released by {o.sentBy}</p>}
                    {(o.declineReason || o.withdrawReason) && <p className="text-xs text-gray-500">{o.declineReason || o.withdrawReason}</p>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2 text-xs font-medium">
                      {o.status === 'Draft' && (
                        <button disabled={busy === o.id} onClick={() => run(o.id, () => api.offerAction(o.id, 'send'))} className="text-blue-600 hover:underline">Release to candidate</button>
                      )}
                      {o.status === 'Sent' && (
                        <>
                          <button disabled={busy === o.id} onClick={() => run(o.id, () => api.offerAction(o.id, 'accept'))} className="text-green-700 hover:underline">Accepted</button>
                          <button onClick={() => setDialog({ kind: 'decline', o })} className="text-red-600 hover:underline">Declined</button>
                        </>
                      )}
                      {['Draft', 'Sent', 'Expired'].includes(o.status) && (
                        <button onClick={() => setDialog({ kind: 'withdraw', o })} className="text-gray-700 hover:underline">Withdraw</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {dialog?.kind === 'decline' && (
        <ReasonDialog title={`${dialog.o.candidateName} declined ${dialog.o.offerNumber}`} submitLabel="Record decline" onClose={() => setDialog(null)}
          onSubmit={(r) => api.offerWithReason(dialog.o.id, 'decline', r).then(load)} />
      )}
      {dialog?.kind === 'withdraw' && (
        <ReasonDialog title={`Withdraw ${dialog.o.offerNumber}`} subtitle="The candidate goes back to the interview stage." submitLabel="Withdraw offer" onClose={() => setDialog(null)}
          onSubmit={(r) => api.offerWithReason(dialog.o.id, 'withdraw', r).then(load)} />
      )}
    </div>
  );
}
