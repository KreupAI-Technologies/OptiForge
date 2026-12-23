'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { CheckCircle2, Circle, MinusCircle, PauseCircle, X } from 'lucide-react';
import {
  ChecklistItem,
  OUTCOMES,
  Onboarding,
  OnboardingStage,
  STAGE_LABEL,
  STATUS_LABEL,
  STEP,
  StepKey,
  onboardingService as api,
} from '@/services/hr-onboarding.service';
import { Badge, Field, ReasonDialog, Shell, day, errText, input } from '../recruitment/ui';

const STAGES: OnboardingStage[] = ['pre_joining', 'joining', 'orientation'];
const btn = 'px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50';

const keyOf = (it: ChecklistItem) => (Object.keys(STEP) as StepKey[]).find((k) => (it.itemName ?? '').startsWith(STEP[k]));

function OutcomeDialog({ p, it, onClose, onSaved }: { p: Onboarding; it: ChecklistItem; onClose: () => void; onSaved: (x: Onboarding) => void }) {
  const options = OUTCOMES[keyOf(it)!]!;
  const [outcome, setOutcome] = useState(options[0].value);
  const [remarks, setRemarks] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell title={it.itemName} subtitle={p.candidateName} onClose={onClose} submitLabel="Record outcome" busy={busy} error={error}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        try {
          onSaved(await api.updateItem(p.id, it.id, { status: 'completed', outcome, remarks: remarks || undefined, evidence: evidence || undefined }));
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}>
      <Field label="Outcome">
        <select className={input} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </Field>
      <Field label="Report link"><input className={input} value={evidence} onChange={(e) => setEvidence(e.target.value)} /></Field>
      <Field label="Remarks"><textarea rows={2} className={input} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
    </Shell>
  );
}

/** One joiner's onboarding with every step that can be taken. */
export default function OnboardingDetail({
  p,
  focus,
  onChange,
  onClose,
}: {
  p: Onboarding;
  focus?: StepKey[];
  onChange: (x?: Onboarding) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<
    | { kind: 'skip' | 'outcome'; it: ChecklistItem }
    | { kind: 'reject'; docId: string; name: string }
    | { kind: 'cancel' }
    | null
  >(null);
  const [newStep, setNewStep] = useState<{ category: OnboardingStage; itemName: string } | null>(null);
  const [joinDate, setJoinDate] = useState(String(p.expectedJoiningDate).slice(0, 10));
  const [docLink, setDocLink] = useState<Record<string, string>>({});
  const [newDoc, setNewDoc] = useState('');
  const open = !['completed', 'cancelled'].includes(p.status);
  const showDocs = !focus || focus.includes('documents');

  const run = async (fn: () => Promise<Onboarding>) => {
    setBusy(true);
    setError(null);
    try {
      onChange(await fn());
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const icon = (it: ChecklistItem) =>
    it.status === 'completed' ? <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
      : it.status === 'skipped' ? <MinusCircle className="h-4 w-4 text-gray-400 shrink-0" />
      : it.status === 'in_progress' ? <PauseCircle className="h-4 w-4 text-orange-500 shrink-0" />
      : <Circle className="h-4 w-4 text-gray-400 shrink-0" />;

  return (
    <aside className="w-[30rem] shrink-0 bg-white border rounded-lg p-3 space-y-3">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="font-semibold text-gray-900">{p.candidateName}</h2>
          <p className="text-xs text-gray-500">{p.onboardingNumber} · {p.candidateEmail || '—'} · joining {day(p.actualJoiningDate ?? p.expectedJoiningDate)}{p.actualJoiningDate ? ' (joined)' : ''}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X /></Button>
      </div>
      <div className="flex items-center gap-2">
        <Badge value={STATUS_LABEL[p.status]} />
        <span className="text-xs text-gray-600">{STAGE_LABEL[p.currentStage]} · {p.completionPercentage}% done</span>
      </div>
      <div className="h-2 bg-gray-100 rounded"><div className="h-2 bg-blue-600 rounded" style={{ width: `${p.completionPercentage}%` }} /></div>
      {p.notes && <p className="text-xs text-gray-600 whitespace-pre-line">{p.notes}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {open && p.currentStage !== 'pre_joining' && !p.actualJoiningDate && (
        <form className="flex items-end gap-2 bg-blue-50 rounded p-2" onSubmit={(e) => { e.preventDefault(); run(() => api.join(p.id, joinDate)); }}>
          <Field label="Reported on"><input type="date" className={input} value={joinDate} onChange={(e) => setJoinDate(e.target.value)} /></Field>
          <button type="submit" disabled={busy} className={`${btn} bg-blue-600 text-white`}>Record joining day</button>
        </form>
      )}

      {STAGES.map((st) => {
        const items = (p.checklistItems ?? []).filter((i) => i.category === st);
        return (
          <div key={st} className="border rounded p-2">
            <p className="font-medium text-sm mb-1">{STAGE_LABEL[st]}</p>
            <ul className="space-y-1">
              {items.map((it) => {
                const k = keyOf(it);
                const focused = focus && k && focus.includes(k);
                return (
                  <li key={it.id} className={`flex items-start gap-2 text-xs ${focused ? 'bg-yellow-50 -mx-1 px-1 rounded' : ''}`}>
                    {icon(it)}
                    <span className="flex-1">
                      {it.itemName}{!it.isMandatory && ' (optional)'}
                      {it.remarks && <span className="text-gray-500"> — {it.remarks}</span>}
                      {it.evidence && <> · <a className="text-blue-600 underline" href={it.evidence} target="_blank" rel="noreferrer">link</a></>}
                      {it.completedBy && DONE(it) && <span className="text-gray-400"> · {it.completedBy}</span>}
                    </span>
                    {open && (it.status === 'pending' || it.status === 'in_progress') && k !== 'documents' && (
                      <>
                        <button disabled={busy} className="text-green-700 hover:underline"
                          onClick={() => (k && OUTCOMES[k] ? setDialog({ kind: 'outcome', it }) : run(() => api.updateItem(p.id, it.id, { status: 'completed' })))}>
                          {k && OUTCOMES[k] ? 'Outcome' : 'Done'}
                        </button>
                        <button className="text-gray-500 hover:underline" onClick={() => setDialog({ kind: 'skip', it })}>Skip</button>
                      </>
                    )}
                    {open && DONE(it) && (
                      <button disabled={busy} className="text-gray-500 hover:underline" onClick={() => run(() => api.updateItem(p.id, it.id, { status: 'pending' }))}>Reopen</button>
                    )}
                  </li>
                );
              })}
            </ul>
            {open && (newStep?.category === st ? (
              <form className="flex gap-1 mt-2" onSubmit={(e) => { e.preventDefault(); if ((newStep.itemName ?? '').trim()) run(() => api.addItem(p.id, { category: st, itemName: (newStep.itemName ?? '').trim() })).then(() => setNewStep(null)); }}>
                <input className={`${input} py-1 text-xs`} placeholder="New step" value={newStep.itemName} onChange={(e) => setNewStep({ category: st, itemName: e.target.value })} />
                <button type="submit" className={`${btn} border bg-white`}>Add</button>
              </form>
            ) : (
              <button className="text-xs text-blue-600 hover:underline mt-1" onClick={() => setNewStep({ category: st, itemName: '' })}>+ Add step</button>
            ))}
          </div>
        );
      })}

      {showDocs && (
        <div className="border rounded p-2">
          <p className="font-medium text-sm mb-1">Joining documents</p>
          <ul className="space-y-1">
            {(p.documents ?? []).map((d) => (
              <li key={d.id} className="text-xs">
                <div className="flex items-center gap-2">
                  <span className="flex-1">{d.documentName}{!d.isMandatory && ' (optional)'} — <Badge value={d.status} />
                    {d.documentUrl && <> · <a className="text-blue-600 underline" href={d.documentUrl} target="_blank" rel="noreferrer">open</a></>}
                    {d.rejectionReason && d.status === 'rejected' && <span className="text-red-600"> {d.rejectionReason}</span>}
                  </span>
                  {open && d.status === 'submitted' && (
                    <>
                      <button disabled={busy} className="text-green-700 hover:underline" onClick={() => run(() => api.updateDocument(p.id, d.id, { action: 'verify' }))}>Verify</button>
                      <button className="text-red-600 hover:underline" onClick={() => setDialog({ kind: 'reject', docId: d.id, name: d.documentName })}>Reject</button>
                    </>
                  )}
                </div>
                {open && ['pending', 'rejected'].includes(d.status) && (
                  <form className="flex gap-1 mt-1" onSubmit={(e) => { e.preventDefault(); run(() => api.updateDocument(p.id, d.id, { action: 'submit', documentUrl: docLink[d.id] || undefined })); }}>
                    <input className={`${input} py-1 text-xs`} placeholder="Link to the received copy (optional)" value={docLink[d.id] ?? ''} onChange={(e) => setDocLink({ ...docLink, [d.id]: e.target.value })} />
                    <button type="submit" disabled={busy} className={`${btn} border bg-white`}>Received</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {open && (
            <form className="flex gap-1 mt-2" onSubmit={(e) => { e.preventDefault(); if (newDoc.trim()) run(() => api.addDocument(p.id, { documentType: 'other', documentName: newDoc.trim() })).then(() => setNewDoc('')); }}>
              <input className={`${input} py-1 text-xs`} placeholder="Ask for another document" value={newDoc} onChange={(e) => setNewDoc(e.target.value)} />
              <button type="submit" className={`${btn} border bg-white`}>Add</button>
            </form>
          )}
        </div>
      )}

      {open && <button className={`${btn} border border-red-300 bg-white text-red-600`} onClick={() => setDialog({ kind: 'cancel' })}>Cancel onboarding</button>}

      {dialog?.kind === 'outcome' && <OutcomeDialog p={p} it={dialog.it} onClose={() => setDialog(null)} onSaved={onChange} />}
      {dialog?.kind === 'skip' && (
        <ReasonDialog title={`Skip: ${dialog.it.itemName}`} optional={!dialog.it.isMandatory} submitLabel="Skip step" onClose={() => setDialog(null)}
          onSubmit={(r) => api.updateItem(p.id, dialog.it.id, { status: 'skipped', remarks: r || undefined }).then(onChange)} />
      )}
      {dialog?.kind === 'reject' && (
        <ReasonDialog title={`Reject: ${dialog.name}`} submitLabel="Reject" onClose={() => setDialog(null)}
          onSubmit={(r) => api.updateDocument(p.id, dialog.docId, { action: 'reject', rejectionReason: r }).then(onChange)} />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog title={`Cancel onboarding of ${p.candidateName}`} submitLabel="Cancel onboarding" onClose={() => setDialog(null)}
          onSubmit={(r) => api.cancel(p.id, r).then(onChange)} />
      )}
    </aside>
  );
}

function DONE(it: ChecklistItem) {
  return it.status === 'completed' || it.status === 'skipped';
}
