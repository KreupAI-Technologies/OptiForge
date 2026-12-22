'use client';

import React, { useState } from 'react';
import { CheckCircle2, Circle, MinusCircle, Printer, X } from 'lucide-react';
import {
  DEPT_KEY,
  DOCUMENT_TYPES,
  EXIT_DEPARTMENTS,
  Exit,
  ExitDepartment,
  ExitDocumentType,
  RESIGNATION_REASONS,
  exitsService as api,
} from '@/services/hr-exits.service';
import { Badge, ReasonDialog, day, errText, input, money } from '../recruitment/ui';
import { AcceptDialog, EarlyReleaseDialog, InterviewDialog, PaymentDialog, SettlementDialog } from './ExitDialogs';
import { printExitDocument } from './print';
import { StageBadge } from './StageBadge';

export type ExitFocus = 'resignation' | 'clearance' | 'interview' | 'settlement' | 'documents';

type Dialog =
  | 'accept' | 'reject' | 'withdraw' | 'early' | 'interview' | 'settlement' | 'pay'
  | { kind: 'na' | 'asset-loss'; id: string; label: string; status?: 'damaged' | 'not_returned' };

const SECTIONS: Array<[ExitFocus, string]> = [
  ['resignation', 'Resignation'],
  ['clearance', 'Clearance'],
  ['interview', 'Exit interview'],
  ['settlement', 'Full & final'],
  ['documents', 'Documents'],
];

const btn = 'px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50';
const primary = `${btn} bg-blue-600 text-white`;
const secondary = `${btn} border bg-white text-gray-700`;
const danger = `${btn} border border-red-300 bg-white text-red-600`;

/** One exit with every step that can be taken on it. */
export default function ExitDetail({
  x,
  focus,
  department,
  onChange,
  onClose,
}: {
  x: Exit;
  focus: ExitFocus;
  department?: ExitDepartment;
  onChange: (x?: Exit) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ExitFocus>(focus);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newItem, setNewItem] = useState({ department: department ?? ('HR' as ExitDepartment), itemName: '' });
  const [newAsset, setNewAsset] = useState({ assetType: 'laptop', assetName: '', assetTag: '' });
  const [interviewAt, setInterviewAt] = useState({ date: '', interviewer: '' });

  const run = async (fn: () => Promise<Exit | unknown>) => {
    setBusy(true);
    setError(null);
    try {
      onChange((await fn()) as Exit);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const live = ['submitted', 'accepted', 'early_release_requested'].includes(x.status);
  const c = x.clearance;
  const s = x.settlement;
  const i = x.exitInterview;
  const depts = department ? [department] : EXIT_DEPARTMENTS;

  return (
    <aside className="w-[30rem] shrink-0 bg-white border rounded-lg p-4 space-y-3">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="font-semibold text-gray-900">{x.employeeName}</h2>
          <p className="text-xs text-gray-500">{x.resignationNumber} · {x.employeeCode} · last day {day(x.lastWorkingDay)}</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-gray-100"><X className="h-4 w-4" /></button>
      </div>
      <StageBadge stage={x.stage} />
      <div className="flex gap-1 border-b">
        {SECTIONS.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-2 py-1 text-xs border-b-2 -mb-px ${tab === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-600'}`}>
            {l}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {tab === 'resignation' && (
        <div className="space-y-2 text-sm">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <dt className="text-gray-500">Resigned on</dt><dd>{day(x.resignationDate)}</dd>
            <dt className="text-gray-500">Reason</dt><dd>{RESIGNATION_REASONS[x.resignationReason] ?? x.resignationReason}</dd>
            <dt className="text-gray-500">Notice</dt><dd>{x.noticePeriodDays} days</dd>
            <dt className="text-gray-500">Requested last day</dt><dd>{day(x.requestedLastDay)}</dd>
            <dt className="text-gray-500">Approved last day</dt><dd>{day(x.approvedLastDay)}</dd>
            <dt className="text-gray-500">Served / shortfall</dt><dd>{x.noticePeriodServed ?? '—'} / {x.shortfallDays ?? '—'} days</dd>
            <dt className="text-gray-500">Days to last day</dt><dd>{live ? x.daysToLastDay : '—'}</dd>
            <dt className="text-gray-500">Decided by</dt><dd>{x.hrApprovedBy ?? '—'}</dd>
            {x.earlyReleaseRequested && (
              <>
                <dt className="text-gray-500">Early release</dt>
                <dd>{day(x.earlyReleaseDate)} — {x.earlyReleaseApproved == null ? 'pending' : x.earlyReleaseApproved ? `approved by ${x.earlyReleaseApprovedBy}` : 'denied'}</dd>
              </>
            )}
          </dl>
          {x.reasonDetails && <p className="text-xs text-gray-700 whitespace-pre-line">{x.reasonDetails}</p>}
          {x.hrComments && <p className="text-xs text-gray-600">Comments: {x.hrComments}</p>}
          {x.resignationLetterUrl && <a className="text-xs text-blue-600 underline" href={x.resignationLetterUrl} target="_blank" rel="noreferrer">Resignation letter</a>}
          <div className="flex flex-wrap gap-2">
            {x.status === 'submitted' && (
              <>
                <button className={primary} onClick={() => setDialog('accept')}>Accept</button>
                <button className={danger} onClick={() => setDialog('reject')}>Reject</button>
              </>
            )}
            {x.status === 'accepted' && <button className={secondary} onClick={() => setDialog('early')}>Request early release</button>}
            {x.status === 'early_release_requested' && (
              <>
                <button className={primary} disabled={busy} onClick={() => run(() => api.decideEarlyRelease(x.id, true))}>Approve early release</button>
                <button className={danger} disabled={busy} onClick={() => run(() => api.decideEarlyRelease(x.id, false))}>Deny</button>
              </>
            )}
            {live && <button className={secondary} onClick={() => setDialog('withdraw')}>Withdrawn</button>}
            {x.stage === 'ready_to_exit' && (
              <button className={primary} disabled={busy} onClick={() => confirm(`Close ${x.employeeName}'s exit and mark them resigned?`) && run(() => api.complete(x.id))}>
                Complete exit
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'clearance' && (
        <div className="space-y-3 text-sm">
          {!c ? (
            <p className="text-xs text-gray-500">Clearance starts when the resignation is accepted.</p>
          ) : (
            <>
              <p className="text-xs text-gray-500">{c.clearanceNumber} · {(c.status ?? '').replace('_', ' ')}{c.allClearedAt ? ` · all cleared ${day(c.allClearedAt)}` : ''}</p>
              {depts.map((d) => {
                const k = DEPT_KEY[d];
                const cleared = (c as any)[`${k}Clearance`] as boolean;
                const items = (c.clearanceItems ?? []).filter((it) => it.department === d);
                return (
                  <div key={d} className="border rounded p-2">
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-medium">{d}</span>
                      {cleared ? (
                        <span className="text-xs text-green-700">Signed off by {(c as any)[`${k}ClearedBy`]}</span>
                      ) : (
                        c.status === 'in_progress' && <button className={primary} disabled={busy} onClick={() => run(() => api.signOff(x.id, d))}>Sign off {d}</button>
                      )}
                    </div>
                    <ul className="space-y-1">
                      {items.map((it) => (
                        <li key={it.id} className="flex items-center gap-2 text-xs">
                          {it.status === 'completed' ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : it.status === 'not_applicable' ? <MinusCircle className="h-4 w-4 text-gray-400" /> : <Circle className="h-4 w-4 text-gray-400" />}
                          <span className="flex-1">{it.itemName}{!it.isMandatory && ' (optional)'}{it.remarks ? ` — ${it.remarks}` : ''}</span>
                          {!cleared && c.status === 'in_progress' && (
                            it.status === 'pending' ? (
                              <>
                                <button disabled={busy} className="text-green-700 hover:underline" onClick={() => run(() => api.updateClearanceItem(x.id, it.id, { status: 'completed' }))}>Done</button>
                                <button className="text-gray-500 hover:underline" onClick={() => setDialog({ kind: 'na', id: it.id, label: it.itemName })}>N/A</button>
                              </>
                            ) : (
                              <button disabled={busy} className="text-gray-500 hover:underline" onClick={() => run(() => api.updateClearanceItem(x.id, it.id, { status: 'pending' }))}>Reopen</button>
                            )
                          )}
                        </li>
                      ))}
                    </ul>
                    {!cleared && c.status === 'in_progress' && d === newItem.department && (
                      <form className="flex gap-1 mt-2" onSubmit={(e) => { e.preventDefault(); if ((newItem.itemName ?? '').trim()) run(() => api.addClearanceItem(x.id, { department: d, itemName: (newItem.itemName ?? '').trim() })).then(() => setNewItem({ ...newItem, itemName: '' })); }}>
                        <input className={`${input} py-1 text-xs`} placeholder={`Add a ${d} item`} value={newItem.itemName} onChange={(e) => setNewItem({ ...newItem, itemName: e.target.value })} />
                        <button type="submit" className={secondary}>Add</button>
                      </form>
                    )}
                    {!cleared && c.status === 'in_progress' && d !== newItem.department && (
                      <button className="text-xs text-blue-600 hover:underline mt-1" onClick={() => setNewItem({ department: d, itemName: '' })}>+ Add item</button>
                    )}
                  </div>
                );
              })}
              {(!department || department === 'IT' || department === 'Admin') && (
                <div className="border rounded p-2">
                  <p className="font-medium mb-1">Assets to return</p>
                  {!c.assetReturns?.length && <p className="text-xs text-gray-500">No assets listed.</p>}
                  <ul className="space-y-1">
                    {(c.assetReturns ?? []).map((a) => (
                      <li key={a.id} className="text-xs flex items-center gap-2">
                        <span className="flex-1">{a.assetName}{a.assetTag ? ` (${a.assetTag})` : ''} — <Badge value={(a.status ?? '').replace('_', ' ')} />{Number(a.recoveryAmount) ? ` recover ${money(a.recoveryAmount)}` : ''}</span>
                        {a.status === 'pending' && !c.itClearance && (
                          <>
                            <button disabled={busy} className="text-green-700 hover:underline" onClick={() => run(() => api.recordAsset(x.id, a.id, { status: 'returned' }))}>Returned</button>
                            <button className="text-orange-600 hover:underline" onClick={() => setDialog({ kind: 'asset-loss', id: a.id, label: a.assetName, status: 'damaged' })}>Damaged</button>
                            <button className="text-red-600 hover:underline" onClick={() => setDialog({ kind: 'asset-loss', id: a.id, label: a.assetName, status: 'not_returned' })}>Missing</button>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                  {!c.itClearance && c.status === 'in_progress' && (
                    <form className="flex gap-1 mt-2" onSubmit={(e) => { e.preventDefault(); if ((newAsset.assetName ?? '').trim()) run(() => api.addAsset(x.id, { ...newAsset, assetName: (newAsset.assetName ?? '').trim(), assetTag: newAsset.assetTag || undefined })).then(() => setNewAsset({ ...newAsset, assetName: '', assetTag: '' })); }}>
                      <select className={`${input} py-1 text-xs w-28`} value={newAsset.assetType} onChange={(e) => setNewAsset({ ...newAsset, assetType: e.target.value })}>
                        {['laptop', 'mobile', 'id_card', 'access_card', 'keys', 'vehicle', 'other'].map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
                      </select>
                      <input className={`${input} py-1 text-xs`} placeholder="Asset" value={newAsset.assetName} onChange={(e) => setNewAsset({ ...newAsset, assetName: e.target.value })} />
                      <input className={`${input} py-1 text-xs w-24`} placeholder="Tag" value={newAsset.assetTag} onChange={(e) => setNewAsset({ ...newAsset, assetTag: e.target.value })} />
                      <button type="submit" className={secondary}>Add</button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'interview' && (
        <div className="space-y-2 text-sm">
          {i ? (
            <>
              <p className="text-xs text-gray-600">{i.interviewNumber} · {day(i.scheduledDate)} with {i.interviewerName ?? '—'} · <Badge value={i.status} /></p>
              {i.status === 'completed' && (
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-gray-500">Reason</dt><dd>{i.reasonForLeaving ?? '—'}</dd>
                  <dt className="text-gray-500">Overall</dt><dd>{i.overallExperience ?? '—'}/5</dd>
                  <dt className="text-gray-500">Job / manager / growth</dt><dd>{i.jobSatisfaction ?? '—'} / {i.managementRating ?? '—'} / {i.careerGrowth ?? '—'}</dd>
                  <dt className="text-gray-500">Pay / balance / environment</dt><dd>{i.compensation ?? '—'} / {i.workLifeBalance ?? '—'} / {i.workEnvironment ?? '—'}</dd>
                  <dt className="text-gray-500">Recommend / rejoin</dt><dd>{i.wouldRecommend == null ? '—' : i.wouldRecommend ? 'Yes' : 'No'} / {i.wouldRejoin == null ? '—' : i.wouldRejoin ? 'Yes' : 'No'}</dd>
                  <dt className="text-gray-500">Next</dt><dd>{[i.newRole, i.newEmployer].filter(Boolean).join(' at ') || '—'}</dd>
                  {i.suggestions && (<><dt className="text-gray-500">Suggestions</dt><dd>{i.suggestions}</dd></>)}
                </dl>
              )}
              {i.status === 'scheduled' && (
                <div className="flex gap-2">
                  <button className={primary} onClick={() => setDialog('interview')}>Record responses</button>
                  <button className={secondary} disabled={busy} onClick={() => run(() => api.closeInterview(x.id, 'no_show'))}>No show</button>
                  <button className={danger} disabled={busy} onClick={() => run(() => api.closeInterview(x.id, 'cancelled'))}>Cancel</button>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-gray-500">Not scheduled.</p>
          )}
          {['accepted', 'early_release_requested'].includes(x.status) && i?.status !== 'completed' && (
            <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (interviewAt.date) run(() => api.scheduleInterview(x.id, { scheduledDate: interviewAt.date, interviewerName: interviewAt.interviewer || undefined })); }}>
              <input type="date" className={`${input} py-1 text-xs`} value={interviewAt.date} onChange={(e) => setInterviewAt({ ...interviewAt, date: e.target.value })} />
              <input className={`${input} py-1 text-xs`} placeholder="Interviewer" value={interviewAt.interviewer} onChange={(e) => setInterviewAt({ ...interviewAt, interviewer: e.target.value })} />
              <button type="submit" className={secondary}>{i ? 'Reschedule' : 'Schedule'}</button>
            </form>
          )}
        </div>
      )}

      {tab === 'settlement' && (
        <div className="space-y-2 text-sm">
          {s ? (
            <>
              <p className="text-xs text-gray-600">{s.settlementNumber} · <Badge value={(s.status ?? '').replace('_', ' ')} />{s.calculatedBy ? ` · calculated by ${s.calculatedBy}` : ''}{s.approvedBy ? ` · approved by ${s.approvedBy}` : ''}</p>
              <table className="w-full text-xs">
                <tbody className="divide-y">
                  <tr><td>Salary ({s.otherEarningsDetails?.salaryDays ?? '—'} of {s.otherEarningsDetails?.daysInMonth ?? '—'} days)</td><td className="text-right">{money(s.salaryDue)}</td></tr>
                  <tr><td>Leave encashment ({s.leaveEncashDays} days)</td><td className="text-right">{money(s.leaveEncashment)}</td></tr>
                  <tr><td>Gratuity ({Number(s.gratuityYears).toFixed(1)} yrs service)</td><td className="text-right">{money(s.gratuity)}</td></tr>
                  <tr><td>Bonus</td><td className="text-right">{money(s.bonus)}</td></tr>
                  <tr><td>Other earnings</td><td className="text-right">{money(s.otherEarnings)}</td></tr>
                  <tr className="font-medium"><td>Total earnings</td><td className="text-right">{money(s.totalEarnings)}</td></tr>
                  <tr><td>Notice shortfall ({s.shortfallDays} days){s.otherEarningsDetails?.noticeWaived ? ' — waived' : ''}</td><td className="text-right">-{money(s.noticePeriodRecovery)}</td></tr>
                  <tr><td>Loan / advance recovery</td><td className="text-right">-{money(Number(s.loanRecovery) + Number(s.advanceRecovery))}</td></tr>
                  <tr><td>Asset recovery</td><td className="text-right">-{money(s.assetRecovery)}</td></tr>
                  <tr><td>Tax / other deductions</td><td className="text-right">-{money(Number(s.taxDeduction) + Number(s.otherDeductions))}</td></tr>
                  <tr className="font-semibold"><td>Net payable</td><td className="text-right">{money(s.netPayable)}</td></tr>
                </tbody>
              </table>
              {s.status === 'paid' && <p className="text-xs text-green-700">Paid {day(s.paymentDate)} by {s.paymentMode?.replace('_', ' ')} — {s.paymentReference}</p>}
            </>
          ) : (
            <p className="text-xs text-gray-500">Not calculated yet.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {x.status === 'accepted' && (!s || ['pending', 'pending_approval'].includes(s.status)) && (
              <button className={primary} onClick={() => setDialog('settlement')}>{s ? 'Recalculate' : 'Calculate settlement'}</button>
            )}
            {s?.status === 'pending_approval' && <button className={primary} disabled={busy} onClick={() => run(() => api.approveSettlement(x.id))}>Approve</button>}
            {s?.status === 'approved' && <button className={primary} onClick={() => setDialog('pay')} disabled={c?.status !== 'completed'} title={c?.status !== 'completed' ? 'Complete the clearance first' : ''}>Record payment</button>}
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-2 text-sm">
          <ul className="space-y-1">
            {(x.exitDocuments ?? []).map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1">{d.documentName} · {d.documentNumber} · issued {day(d.generatedAt)}{d.deliveredAt ? ` · delivered by ${d.deliveryMode?.replace('_', ' ')}` : ''}</span>
                <button className="text-blue-600 hover:underline flex items-center gap-1" onClick={() => api.documentData(x.id, d.id).then(printExitDocument).catch((e) => setError(errText(e)))}>
                  <Printer className="h-3 w-3" /> Print
                </button>
                {d.status === 'generated' && (
                  <button disabled={busy} className="text-green-700 hover:underline" onClick={() => run(() => api.deliverDocument(x.id, d.id, { deliveryMode: 'email' }))}>Mark emailed</button>
                )}
              </li>
            ))}
          </ul>
          {['accepted', 'exited'].includes(x.status) && (
            <div className="flex flex-wrap gap-2">
              {(Object.keys(DOCUMENT_TYPES) as ExitDocumentType[])
                .filter((t) => !x.exitDocuments.some((d) => d.documentType === t))
                .map((t) => (
                  <button key={t} className={secondary} disabled={busy} onClick={() => run(() => api.generateDocument(x.id, t))}>Issue {DOCUMENT_TYPES[t]}</button>
                ))}
            </div>
          )}
          <p className="text-xs text-gray-500">The relieving letter needs the clearance complete and the settlement paid; documents are issued from the last working day.</p>
        </div>
      )}

      {dialog === 'accept' && <AcceptDialog x={x} onClose={() => setDialog(null)} onSaved={onChange} />}
      {dialog === 'early' && <EarlyReleaseDialog x={x} onClose={() => setDialog(null)} onSaved={onChange} />}
      {dialog === 'interview' && <InterviewDialog x={x} onClose={() => setDialog(null)} onSaved={onChange} />}
      {dialog === 'settlement' && <SettlementDialog x={x} onClose={() => setDialog(null)} onSaved={onChange} />}
      {dialog === 'pay' && <PaymentDialog x={x} onClose={() => setDialog(null)} onSaved={onChange} />}
      {dialog === 'reject' && (
        <ReasonDialog title={`Reject ${x.resignationNumber}`} label="Comments" submitLabel="Reject" onClose={() => setDialog(null)}
          onSubmit={(r) => api.reject(x.id, r).then(onChange)} />
      )}
      {dialog === 'withdraw' && (
        <ReasonDialog title={`${x.employeeName} withdrew the resignation`} optional submitLabel="Mark withdrawn" onClose={() => setDialog(null)}
          onSubmit={(r) => api.withdraw(x.id, r || undefined).then(onChange)} />
      )}
      {typeof dialog === 'object' && dialog?.kind === 'na' && (
        <ReasonDialog title={`Not applicable: ${dialog.label}`} label="Why it does not apply" submitLabel="Mark N/A" onClose={() => setDialog(null)}
          onSubmit={(r) => api.updateClearanceItem(x.id, dialog.id, { status: 'not_applicable', remarks: r }).then(onChange)} />
      )}
      {typeof dialog === 'object' && dialog?.kind === 'asset-loss' && (
        <ReasonDialog title={`${dialog.status === 'damaged' ? 'Damaged' : 'Not returned'}: ${dialog.label}`} label="Amount to recover (₹, 0 to write off)" submitLabel="Record"
          onClose={() => setDialog(null)}
          onSubmit={(r) => {
            const amount = Number(r);
            if (!Number.isFinite(amount) || amount < 0) return Promise.reject(new Error('Enter an amount, 0 or more'));
            return api.recordAsset(x.id, dialog.id, { status: dialog.status!, recoveryAmount: amount }).then(onChange);
          }} />
      )}
    </aside>
  );
}
