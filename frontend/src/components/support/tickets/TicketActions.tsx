'use client';

import React, { useEffect, useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { Agent, supportDesk, Ticket } from '@/services/support-desk.service';

export type TicketAction = 'assign' | 'start' | 'pend' | 'resume' | 'reply' | 'note' | 'resolve' | 'close' | 'reopen' | 'escalate' | 'cancel' | 'rate';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** The actions open to a ticket in its current status, most likely first. */
export function availableActions(t: Ticket): TicketAction[] {
  switch (t.status) {
    case 'new':
      return ['assign', 'reply', 'escalate', 'cancel', 'note'];
    case 'assigned':
      return ['start', 'reply', 'resolve', 'pend', 'assign', 'escalate', 'cancel', 'note'];
    case 'in_progress':
      return ['resolve', 'reply', 'pend', 'assign', 'escalate', 'cancel', 'note'];
    case 'pending':
      return ['resume', 'reply', 'resolve', 'escalate', 'cancel', 'note'];
    case 'resolved':
      return ['close', 'reopen', ...(t.csatScore ? [] : (['rate'] as TicketAction[])), 'note'];
    case 'closed':
      return ['reopen', ...(t.csatScore ? [] : (['rate'] as TicketAction[])), 'note'];
    default:
      return ['note'];
  }
}

export const ACTION_LABEL: Record<TicketAction, string> = {
  assign: 'Assign',
  start: 'Start work',
  pend: 'Wait on customer',
  resume: 'Resume',
  reply: 'Reply',
  note: 'Internal note',
  resolve: 'Resolve',
  close: 'Close',
  reopen: 'Reopen',
  escalate: 'Escalate',
  cancel: 'Cancel ticket',
  rate: 'Record CSAT',
};

/** Actions that need no input run straight away. */
export const INSTANT: TicketAction[] = ['start', 'resume'];

export function runInstant(t: Ticket, _a: TicketAction) {
  return supportDesk.start(t.id);
}

/** Form for an action that needs input. */
export function TicketActionDialog({
  action,
  ticket,
  onClose,
  onDone,
}: {
  action: TicketAction;
  ticket: Ticket;
  onClose: () => void;
  onDone: (t: Ticket) => void;
}) {
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');
  const [agentId, setAgentId] = useState(ticket.assignedAgentId ?? '');
  const [team, setTeam] = useState(ticket.assignedTeam ?? '');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [to, setTo] = useState('');
  const [score, setScore] = useState('5');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (action !== 'assign') return;
    supportDesk
      .agents()
      .then(setAgents)
      .catch((e) => setError(e.message));
  }, [action]);

  const submit = async () => {
    setError(null);
    const t = text.trim();
    const need = (cond: boolean, msg: string) => {
      if (!cond) throw new Error(msg);
    };
    setBusy(true);
    try {
      let r: Ticket;
      switch (action) {
        case 'assign':
          need(!!agentId, 'Pick the agent');
          r = await supportDesk.assign(ticket.id, agentId, team.trim() || undefined);
          break;
        case 'pend':
          need(t.length >= 3, 'Say what you are waiting for');
          r = await supportDesk.pend(ticket.id, t);
          break;
        case 'reply':
        case 'note':
          need(t.length >= 1, action === 'reply' ? 'Write the reply' : 'Write the note');
          r = await supportDesk.comment(ticket.id, t, action === 'note');
          break;
        case 'resolve':
          need(t.length >= 3, 'Describe the resolution');
          r = await supportDesk.resolve(ticket.id, t, notes.trim() || undefined);
          break;
        case 'close':
          r = await supportDesk.close(ticket.id, t || undefined);
          break;
        case 'reopen':
          need(t.length >= 3, 'Say why the ticket is reopened');
          r = await supportDesk.reopen(ticket.id, t);
          break;
        case 'escalate':
          need(t.length >= 3, 'Give the reason for escalating');
          r = await supportDesk.escalate(ticket.id, t, to.trim() || undefined);
          break;
        case 'cancel':
          need(t.length >= 3, 'Give the reason');
          r = await supportDesk.cancel(ticket.id, t);
          break;
        case 'rate':
          r = await supportDesk.rate(ticket.id, Number(score), t || undefined);
          break;
        default:
          r = await supportDesk.start(ticket.id);
      }
      onDone(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const textLabel: Partial<Record<TicketAction, string>> = {
    pend: 'Waiting on the customer for',
    reply: 'Reply to the customer',
    note: 'Internal note (not shown to the customer)',
    resolve: 'Resolution',
    close: 'Closing reason (optional)',
    reopen: 'Why is it reopened?',
    escalate: 'Reason',
    cancel: 'Reason for cancelling',
    rate: 'Customer feedback (optional)',
  };

  return (
    <Shell
      title={ACTION_LABEL[action]}
      subtitle={`${ticket.ticketNumber}: ${ticket.subject}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={ACTION_LABEL[action]}
      busy={busy}
      error={error}
    >
      {action === 'assign' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Agent
            <select
              className={input}
              value={agentId}
              onChange={(e) => {
                setAgentId(e.target.value);
                const a = agents.find((x) => x.id === e.target.value);
                if (a?.team) setTeam(a.team);
              }}
            >
              <option value="">Pick an agent</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.team ? ` (${a.team})` : ''} · {a.status}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Team
            <input className={input} value={team} onChange={(e) => setTeam(e.target.value)} />
          </label>
          {!agents.length && <p className="text-xs text-gray-500 col-span-2">Add agents under Support → Team → Agents.</p>}
        </div>
      )}
      {action === 'rate' && (
        <label className="text-sm block">
          Score
          <select className={input} value={score} onChange={(e) => setScore(e.target.value)}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </label>
      )}
      {action !== 'assign' && (
        <label className="text-sm block">
          {textLabel[action]}
          <textarea className={input} rows={action === 'reply' || action === 'resolve' ? 5 : 3} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
      {action === 'resolve' && (
        <label className="text-sm block">
          Internal notes (optional)
          <textarea className={input} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      )}
      {action === 'escalate' && (
        <label className="text-sm block">
          Escalate to (optional)
          <input className={input} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Team lead, manager, ..." />
        </label>
      )}
    </Shell>
  );
}
