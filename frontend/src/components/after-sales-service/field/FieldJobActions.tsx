'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  FieldJob,
  fieldService,
  TechSuggestion,
  TIME_SLOTS,
} from '@/services/field-service.service';

export type FieldAction = 'assign' | 'unassign' | 'reschedule' | 'dispatch' | 'start' | 'complete' | 'cancel' | 'note' | 'delete';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

export function fieldActions(j: FieldJob): FieldAction[] {
  switch (j.status) {
    case 'scheduled':
      return ['assign', 'reschedule', 'cancel', 'note', 'delete'];
    case 'assigned':
      return ['dispatch', 'assign', 'reschedule', 'unassign', 'cancel', 'note'];
    case 'dispatched':
      return ['start', 'reschedule', 'unassign', 'cancel', 'note'];
    case 'in_progress':
      return ['complete', 'note'];
    default:
      return ['note'];
  }
}

export const FIELD_ACTION_LABEL: Record<FieldAction, string> = {
  assign: 'Assign technician',
  unassign: 'Unassign',
  reschedule: 'Reschedule',
  dispatch: 'Dispatch',
  start: 'Check in (start)',
  complete: 'Complete visit',
  cancel: 'Cancel job',
  note: 'Add note',
  delete: 'Delete',
};

/** Actions that need no input run straight away. */
export const FIELD_INSTANT: FieldAction[] = ['dispatch', 'start'];

export function runFieldInstant(j: FieldJob, a: FieldAction) {
  return a === 'dispatch' ? fieldService.dispatch(j.id) : fieldService.start(j.id);
}

/** Form for a field job action that needs input. */
export function FieldJobActionDialog({
  action,
  job,
  onClose,
  onDone,
}: {
  action: FieldAction;
  job: FieldJob;
  onClose: () => void;
  onDone: (j: FieldJob | null) => void;
}) {
  const [text, setText] = useState('');
  const [techId, setTechId] = useState('');
  const [override, setOverride] = useState(false);
  const [suggestions, setSuggestions] = useState<TechSuggestion[] | null>(null);
  const [date, setDate] = useState(job.scheduledDate.slice(0, 10));
  const [slot, setSlot] = useState(job.scheduledTimeSlot ?? '');
  const [hours, setHours] = useState('');
  const [rate, setRate] = useState('');
  const [travel, setTravel] = useState('');
  const [other, setOther] = useState('');
  const [signature, setSignature] = useState('');
  const [rating, setRating] = useState('');
  const [feedback, setFeedback] = useState('');
  const [notes, setNotes] = useState('');
  const [followUp, setFollowUp] = useState(false);
  const [parts, setParts] = useState<Array<{ partNumber: string; description: string; quantity: string; unitPrice: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (action !== 'assign') return;
    fieldService
      .suggestions(job.id)
      .then((s) => {
        setSuggestions(s);
        if (s[0] && !s[0].full) setTechId(s[0].technicianId);
      })
      .catch((e) => setError(e.message));
  }, [action, job.id]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
    try {
      let out: FieldJob | null = null;
      if (action === 'assign') {
        if (!techId) throw new Error('Pick a technician');
        out = await fieldService.assign(job.id, techId, override);
      } else if (action === 'unassign') {
        out = await fieldService.unassign(job.id, text.trim() || undefined);
      } else if (action === 'reschedule') {
        if (!date) throw new Error('Pick the new date');
        out = await fieldService.reschedule(job.id, { scheduledDate: date, scheduledTimeSlot: slot || undefined, reason: text.trim() || undefined });
      } else if (action === 'complete') {
        if (text.trim().length < 3) throw new Error('Describe the work performed');
        const used = parts
          .filter((p) => (p.description ?? '').trim())
          .map((p) => ({
            partNumber: (p.partNumber ?? '').trim() || undefined,
            description: (p.description ?? '').trim(),
            quantity: Number(p.quantity) || 1,
            unitPrice: Number(p.unitPrice) || 0,
          }));
        out = await fieldService.complete(job.id, {
          workPerformed: text.trim(),
          partsUsed: used,
          laborHours: num(hours),
          laborRate: num(rate),
          travelCost: num(travel),
          otherCharges: num(other),
          customerSignature: signature.trim() || undefined,
          customerRating: num(rating),
          customerFeedback: feedback.trim() || undefined,
          completionNotes: notes.trim() || undefined,
          followUpRequired: followUp,
        });
      } else if (action === 'cancel') {
        if (text.trim().length < 3) throw new Error('Give the reason');
        out = await fieldService.cancel(job.id, text.trim());
      } else if (action === 'note') {
        if (text.trim().length < 3) throw new Error('Write the note');
        out = await fieldService.addNote(job.id, text.trim());
      } else if (action === 'delete') {
        await fieldService.remove(job.id);
      }
      onDone(out);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const title = `${FIELD_ACTION_LABEL[action]}: ${job.jobNumber}`;
  return (
    <Shell title={title} subtitle={job.customerName} onClose={onClose} onSubmit={submit} submitLabel={FIELD_ACTION_LABEL[action]} busy={busy} error={error} wide={action === 'complete'}>
      {action === 'assign' && (
        <div className="space-y-2">
          {!suggestions && <p className="text-sm text-gray-500">Finding technicians…</p>}
          {suggestions?.length === 0 && <p className="text-sm text-gray-500">No active technicians. Add them on the technicians page.</p>}
          {suggestions?.map((s) => (
            <label key={s.technicianId} className={`flex items-start gap-2 border rounded-lg p-2 cursor-pointer ${techId === s.technicianId ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}>
              <input type="radio" name="tech" checked={techId === s.technicianId} onChange={() => setTechId(s.technicianId)} className="mt-1" />
              <span className="text-sm">
                <span className="font-medium">{s.technicianName}</span>
                {s.full && <span className="ml-2 text-xs text-red-600">day full</span>}
                <span className="block text-xs text-gray-500">{(s.reasons ?? []).join(' · ')}</span>
              </span>
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
            Book even if the technician&apos;s day is full
          </label>
        </div>
      )}
      {action === 'reschedule' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Date
            <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="text-sm">
            Time slot
            <select className={input} value={slot} onChange={(e) => setSlot(e.target.value)}>
              <option value="">Any time</option>
              {TIME_SLOTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {action === 'complete' ? (
        <div className="space-y-3">
          <label className="text-sm block">
            Work performed
            <textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} required />
          </label>
          <div>
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm font-medium">Parts used</span>
              <button type="button" onClick={() => setParts((p) => [...p, { partNumber: '', description: '', quantity: '1', unitPrice: '0' }])} className="text-xs text-blue-600 inline-flex items-center gap-1">
                <Plus className="h-3 w-3" /> Add part
              </button>
            </div>
            {parts.map((p, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 mb-1">
                {(['partNumber', 'description', 'quantity', 'unitPrice'] as const).map((k) => (
                  <input
                    key={k}
                    className={`${input} ${k === 'description' ? 'col-span-5' : k === 'partNumber' ? 'col-span-3' : k === 'quantity' ? 'col-span-1' : 'col-span-2'}`}
                    placeholder={k === 'partNumber' ? 'Part no.' : k === 'description' ? 'Description' : k === 'quantity' ? 'Qty' : 'Unit price'}
                    type={k === 'quantity' || k === 'unitPrice' ? 'number' : 'text'}
                    value={p[k]}
                    onChange={(e) => setParts((all) => all.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))}
                  />
                ))}
                <button type="button" aria-label="Remove part" onClick={() => setParts((all) => all.filter((_, j) => j !== i))} className="text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2">
            <label className="text-sm">Labour hours<input type="number" step="0.25" className={input} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="from check-in" /></label>
            <label className="text-sm">Rate / hour<input type="number" className={input} value={rate} onChange={(e) => setRate(e.target.value)} /></label>
            <label className="text-sm">Travel cost<input type="number" className={input} value={travel} onChange={(e) => setTravel(e.target.value)} /></label>
            <label className="text-sm">Other<input type="number" className={input} value={other} onChange={(e) => setOther(e.target.value)} /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Signed off by (customer)<input className={input} value={signature} onChange={(e) => setSignature(e.target.value)} /></label>
            <label className="text-sm">
              Customer rating
              <select className={input} value={rating} onChange={(e) => setRating(e.target.value)}>
                <option value="">Not rated</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="text-sm block">Customer feedback<input className={input} value={feedback} onChange={(e) => setFeedback(e.target.value)} /></label>
          <label className="text-sm block">Notes<input className={input} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)} />
            Another visit is needed (the service request stays open)
          </label>
        </div>
      ) : (
        action !== 'assign' && action !== 'delete' && (
          <label className="text-sm block">
            {action === 'cancel' ? 'Reason' : action === 'note' ? 'Note' : 'Note (optional)'}
            <textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        )
      )}
      {action === 'delete' && <p className="text-sm text-gray-600">Delete this unassigned job? Use cancel for a job that was already planned.</p>}
    </Shell>
  );
}
