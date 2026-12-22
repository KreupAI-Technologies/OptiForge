'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Edit, Lock, MessageSquare } from 'lucide-react';
import {
  fmtDateTime,
  fmtMinutes,
  humanise,
  OPEN_STATUSES,
  PRIORITY_TONE,
  supportDesk,
  Ticket,
  TICKET_SLA_LABEL,
  TICKET_SLA_TONE,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_TONE,
} from '@/services/support-desk.service';
import { ACTION_LABEL, availableActions, INSTANT, runInstant, TicketAction, TicketActionDialog } from './TicketActions';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-900">{children || '-'}</dd>
    </div>
  );
}

/** One ticket: details, SLA clock, conversation, actions and history. */
export function TicketDetail({ id }: { id: string }) {
  const [t, setT] = useState<Ticket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<TicketAction | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setT(await supportDesk.get(id));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!t) return <p className="p-6 text-sm text-gray-500">{error ?? 'Loading…'}</p>;

  const act = async (a: TicketAction) => {
    setError(null);
    if (INSTANT.includes(a)) {
      try {
        await runInstant(t, a);
        load();
      } catch (e: any) {
        setError(e.message);
      }
    } else setDialog(a);
  };

  const editable = OPEN_STATUSES.includes(t.status);

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link href="/support/tickets" aria-label="Back to tickets" className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{t.ticketNumber}</h1>
            <p className="text-gray-700">{t.subject}</p>
            <div className="flex flex-wrap gap-2 mt-1">
              <span className={`text-xs px-2 py-0.5 rounded-full ${TICKET_STATUS_TONE[t.status]}`}>{TICKET_STATUS_LABEL[t.status]}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${PRIORITY_TONE[t.priority] ?? ''}`}>{t.priority}</span>
              <span className={`text-xs px-2 py-0.5 rounded ${TICKET_SLA_TONE[t.slaStatus]}`}>SLA {TICKET_SLA_LABEL[t.slaStatus]}</span>
              {t.escalationLevel > 0 && (
                <span className="text-xs px-2 py-0.5 rounded bg-purple-100 text-purple-700">
                  Escalated L{t.escalationLevel}
                  {t.escalatedTo ? ` · ${t.escalatedTo}` : ''}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <Link href={`/support/tickets/edit/${t.id}`} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
              <Edit className="h-4 w-4" /> Edit
            </Link>
          )}
          {availableActions(t).map((a) => (
            <button
              key={a}
              onClick={() => act(a)}
              className={`px-3 py-2 text-sm rounded-lg border ${a === 'cancel' ? 'text-red-600' : ''} ${
                a === availableActions(t)[0] ? 'bg-blue-600 text-white border-blue-600' : 'hover:bg-gray-50'
              }`}
            >
              {ACTION_LABEL[a]}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2">Description</h2>
            <p className="text-sm whitespace-pre-wrap text-gray-800">{t.description}</p>
            {t.resolution && (
              <div className="mt-3 p-3 rounded bg-green-50 text-sm">
                <p className="font-medium text-green-800">Resolution</p>
                <p className="whitespace-pre-wrap">{t.resolution}</p>
                {t.resolutionNotes && <p className="text-xs text-gray-600 mt-1">{t.resolutionNotes}</p>}
              </div>
            )}
          </div>

          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2 flex items-center gap-2">
              <MessageSquare className="h-4 w-4" /> Conversation
            </h2>
            {!t.comments?.length && <p className="text-sm text-gray-500">No replies or notes yet.</p>}
            <ul className="space-y-2">
              {t.comments?.map((c) => (
                <li key={c.id} className={`p-3 rounded text-sm ${c.isInternal ? 'bg-yellow-50 border border-yellow-200' : 'bg-gray-50'}`}>
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    {c.isInternal && <Lock className="h-3 w-3" />}
                    {c.authorName ?? 'Agent'} · {fmtDateTime(c.createdAt)} {c.isInternal ? '· internal' : ''}
                  </p>
                  <p className="whitespace-pre-wrap">{c.content}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2">History</h2>
            <ol className="space-y-1 text-sm">
              {t.history?.map((h) => (
                <li key={h.id} className="flex gap-2">
                  <span className="text-xs text-gray-500 w-40 shrink-0">{fmtDateTime(h.createdAt)}</span>
                  <span>
                    <span className="font-medium">{humanise(h.action)}</span>
                    {h.oldValue && h.newValue && h.oldValue !== h.newValue ? ` (${humanise(h.oldValue)} → ${humanise(h.newValue)})` : ''}
                    {h.notes ? `: ${h.notes}` : ''}
                    <span className="text-xs text-gray-500"> · {h.performedBy}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-4">
          <dl className="bg-white border rounded-lg p-4 grid grid-cols-1 gap-3">
            <h2 className="font-semibold">SLA</h2>
            <Field label="Target">{t.remarks}</Field>
            <Field label="First response due">
              {fmtDateTime(t.firstResponseDue)}
              {t.firstResponseAt && (
                <span className={`block text-xs ${t.firstResponseBreached ? 'text-red-600' : 'text-green-700'}`}>
                  Responded {fmtDateTime(t.firstResponseAt)}
                  {t.firstResponseBreached ? ' (late)' : ''}
                </span>
              )}
            </Field>
            <Field label="Resolution due">
              {fmtDateTime(t.resolutionDue)}
              {t.minutesToResolutionDue != null && (
                <span className={`block text-xs ${t.minutesToResolutionDue < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                  {fmtMinutes(t.minutesToResolutionDue)} {t.minutesToResolutionDue < 0 ? 'over' : 'left'}
                </span>
              )}
            </Field>
            {t.resolvedAt && <Field label="Resolved">{`${fmtDateTime(t.resolvedAt)} by ${t.resolvedBy ?? '-'}`}</Field>}
            {t.reopenCount > 0 && <Field label="Reopened">{`${t.reopenCount} time(s)`}</Field>}
            {t.csatScore != null && <Field label="CSAT">{`${t.csatScore}/5${t.csatFeedback ? `: ${t.csatFeedback}` : ''}`}</Field>}
          </dl>
          <dl className="bg-white border rounded-lg p-4 grid grid-cols-1 gap-3">
            <h2 className="font-semibold">Customer</h2>
            <Field label="Name">
              {t.customerId ? (
                <Link href={`/crm/customers/360?id=${t.customerId}`} className="text-blue-600 hover:underline">
                  {t.customerName}
                </Link>
              ) : (
                t.customerName
              )}
            </Field>
            <Field label="Email">{t.customerEmail}</Field>
            <Field label="Phone">{t.customerPhone}</Field>
            <Field label="Organisation">{t.companyName}</Field>
          </dl>
          <dl className="bg-white border rounded-lg p-4 grid grid-cols-1 gap-3">
            <h2 className="font-semibold">Handling</h2>
            <Field label="Agent">{t.assignedAgentName}</Field>
            <Field label="Team">{t.assignedTeam}</Field>
            <Field label="Channel">{humanise(t.channel)}</Field>
            <Field label="Type">{humanise(t.ticketType)}</Field>
            <Field label="Created">{fmtDateTime(t.createdAt)}</Field>
            {t.tags?.length ? <Field label="Tags">{(t.tags ?? []).join(', ')}</Field> : null}
          </dl>
        </div>
      </div>

      {dialog && (
        <TicketActionDialog
          action={dialog}
          ticket={t}
          onClose={() => setDialog(null)}
          onDone={(n) => {
            setDialog(null);
            setT(n);
          }}
        />
      )}
    </div>
  );
}
