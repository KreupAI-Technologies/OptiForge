'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { afterSalesRequests, ServiceRequest } from '@/services/after-sales-requests.service';

export type SrAction = 'acknowledge' | 'assign' | 'start' | 'hold' | 'resume' | 'resolve' | 'close' | 'reopen' | 'escalate' | 'cancel' | 'note';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** The actions open to a request in its current status, in the order they are offered. */
export function availableActions(r: ServiceRequest): SrAction[] {
  switch (r.status) {
    case 'open':
      return ['acknowledge', 'assign', 'escalate', 'cancel', 'note'];
    case 'acknowledged':
      return r.assignedTechnician ? ['start', 'assign', 'resolve', 'escalate', 'cancel', 'note'] : ['assign', 'resolve', 'escalate', 'cancel', 'note'];
    case 'in_progress':
      return ['resolve', 'hold', 'assign', 'escalate', 'cancel', 'note'];
    case 'on_hold':
      return ['resume', 'resolve', 'assign', 'escalate', 'cancel', 'note'];
    case 'resolved':
      return ['close', 'reopen', 'note'];
    case 'closed':
      return ['reopen', 'note'];
    default:
      return ['note'];
  }
}

export const ACTION_LABEL: Record<SrAction, string> = {
  acknowledge: 'Acknowledge',
  assign: 'Assign technician',
  start: 'Start work',
  hold: 'Put on hold',
  resume: 'Resume',
  resolve: 'Resolve',
  close: 'Close',
  reopen: 'Reopen',
  escalate: 'Escalate',
  cancel: 'Cancel request',
  note: 'Add note',
};

/** Actions that need no input run straight away. */
export const INSTANT: SrAction[] = ['acknowledge', 'start', 'resume'];

export function runInstant(r: ServiceRequest, a: SrAction) {
  if (a === 'acknowledge') return afterSalesRequests.acknowledge(r.id);
  if (a === 'start') return afterSalesRequests.start(r.id);
  return afterSalesRequests.resume(r.id);
}

/** Form for an action that needs input (assign, resolve, close, ...). */
export function ServiceRequestActionDialog({
  action,
  request,
  onClose,
  onDone,
}: {
  action: SrAction;
  request: ServiceRequest;
  onClose: () => void;
  onDone: (r: ServiceRequest) => void;
}) {
  const [text, setText] = useState('');
  const [technician, setTechnician] = useState(request.assignedTechnician ?? '');
  const [team, setTeam] = useState(request.assignedTeam ?? '');
  const [scheduled, setScheduled] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [labor, setLabor] = useState('');
  const [parts, setParts] = useState<Array<{ partNumber: string; description: string; quantity: string }>>([]);
  const [rating, setRating] = useState('');
  const [feedback, setFeedback] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const t = text.trim();
    const need = (cond: boolean, msg: string) => {
      if (!cond) throw new Error(msg);
    };
    setBusy(true);
    try {
      let r: ServiceRequest;
      switch (action) {
        case 'assign':
          need(technician.trim().length > 0, 'Enter the technician');
          r = await afterSalesRequests.assign(request.id, {
            technician: technician.trim(),
            team: team.trim() || undefined,
            scheduledDate: scheduled ? new Date(scheduled).toISOString() : undefined,
          });
          break;
        case 'hold':
          need(t.length >= 3, 'Say what the request is waiting for');
          r = await afterSalesRequests.hold(request.id, t);
          break;
        case 'resolve':
          need(t.length >= 3, 'Describe the fix');
          r = await afterSalesRequests.resolve(request.id, {
            resolution: t,
            rootCause: rootCause.trim() || undefined,
            laborHours: labor ? Number(labor) : undefined,
            partsUsed: parts
              .filter((p) => (p.description ?? '').trim())
              .map((p) => ({ partNumber: (p.partNumber ?? '').trim() || undefined, description: (p.description ?? '').trim(), quantity: Number(p.quantity) || 1 })),
          });
          break;
        case 'close':
          r = await afterSalesRequests.close(request.id, {
            closureNotes: t || undefined,
            customerRating: rating ? Number(rating) : undefined,
            customerFeedback: feedback.trim() || undefined,
          });
          break;
        case 'reopen':
          need(t.length >= 3, 'Say why the request is reopened');
          r = await afterSalesRequests.reopen(request.id, t);
          break;
        case 'escalate':
          need(t.length >= 3, 'Give the reason for escalating');
          r = await afterSalesRequests.escalate(request.id, t, to.trim() || undefined);
          break;
        case 'cancel':
          need(t.length >= 3, 'Give the reason');
          r = await afterSalesRequests.cancel(request.id, t);
          break;
        default:
          need(t.length >= 3, 'Write the note');
          r = await afterSalesRequests.addNote(request.id, t);
      }
      onDone(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const textLabel: Partial<Record<SrAction, string>> = {
    hold: 'Waiting for (parts, customer access, ...)',
    resolve: 'Resolution: what was done',
    close: 'Closing notes (optional)',
    reopen: 'Why is it reopened?',
    escalate: 'Reason',
    cancel: 'Reason for cancelling',
    note: 'Note',
  };

  return (
    <Shell
      title={ACTION_LABEL[action]}
      subtitle={`${request.requestNumber}: ${request.subject}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={ACTION_LABEL[action]}
      busy={busy}
      error={error}
      wide={action === 'resolve'}
    >
      {action === 'assign' && (
        <>
          <label className="text-sm block">
            Technician
            <input className={input} value={technician} onChange={(e) => setTechnician(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">
              Team (optional)
              <input className={input} value={team} onChange={(e) => setTeam(e.target.value)} />
            </label>
            <label className="text-sm">
              Visit scheduled for (optional)
              <input type="datetime-local" className={input} value={scheduled} onChange={(e) => setScheduled(e.target.value)} />
            </label>
          </div>
        </>
      )}
      {action !== 'assign' && (
        <label className="text-sm block">
          {textLabel[action]}
          <textarea className={input} rows={action === 'resolve' ? 4 : 3} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
      {action === 'resolve' && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-sm col-span-2">
              Root cause
              <input className={input} value={rootCause} onChange={(e) => setRootCause(e.target.value)} />
            </label>
            <label className="text-sm">
              Labour hours
              <input type="number" min={0} step={0.25} className={input} value={labor} onChange={(e) => setLabor(e.target.value)} />
            </label>
          </div>
          <div>
            <div className="flex justify-between items-center">
              <p className="text-sm">Parts used</p>
              <button type="button" className="text-xs text-blue-600 flex items-center gap-1" onClick={() => setParts((p) => [...p, { partNumber: '', description: '', quantity: '1' }])}>
                <Plus className="h-3 w-3" /> Add part
              </button>
            </div>
            {parts.map((p, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 mt-1">
                <input className={`${input} col-span-3`} placeholder="Part no." value={p.partNumber} onChange={(e) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, partNumber: e.target.value } : x)))} />
                <input className={`${input} col-span-6`} placeholder="Description" value={p.description} onChange={(e) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                <input type="number" min={0} className={`${input} col-span-2`} value={p.quantity} onChange={(e) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
                <button type="button" aria-label="Remove part" className="col-span-1 text-red-600" onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {action === 'close' && (
        <div className="grid grid-cols-3 gap-3">
          <label className="text-sm">
            Customer rating
            <select className={input} value={rating} onChange={(e) => setRating(e.target.value)}>
              <option value="">Not given</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm col-span-2">
            Customer feedback
            <input className={input} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          </label>
        </div>
      )}
      {action === 'escalate' && (
        <label className="text-sm block">
          Escalate to (optional)
          <input className={input} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Supervisor, team or person" />
        </label>
      )}
    </Shell>
  );
}
