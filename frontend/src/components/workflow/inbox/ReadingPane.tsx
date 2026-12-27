'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Forward,
  Paperclip,
  X,
  XCircle,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { dateText, dateTimeText } from '@/lib/date-text';
import { readable } from '@/lib/readable';
import { openUrl, safeUrl } from '@/lib/safe-url';
import { cn } from '@/lib/utils';
import { approvalService } from '@/services/ApprovalService';
import { AttachmentsService } from '@/services/attachments.service';
import type { InboxAction, InboxDetail, InboxRecord, InboxStep } from '@/services/workflow-inbox.service';
import { dueText, fileSize, initials, money } from './inbox-text';

const STATUS: Record<InboxDetail['status'], { text: string; look: string }> = {
  pending: { text: 'Waiting', look: 'bg-amber-50 text-amber-800' },
  approved: { text: 'Approved', look: 'bg-green-50 text-green-800' },
  rejected: { text: 'Rejected', look: 'bg-red-50 text-red-800' },
  cancelled: { text: 'Cancelled', look: 'bg-gray-100 text-gray-700' },
};

export const sentence = (text: string) => {
  const words = text.replace(/[_-]+/g, ' ').trim();
  return words && words[0].toUpperCase() + words.slice(1);
};

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-800',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-1.5 text-sm font-semibold text-gray-900">{children}</h3>
);

function RecordCard({ record }: { record: InboxRecord }) {
  const write = (value: string | number, kind?: 'money' | 'date') =>
    kind === 'money' ? money(Number(value), record.currency) : kind === 'date' ? dateText(value) : readable(value);
  const priced = record.lines.some((l) => l.total !== null);
  return (
    <section aria-label={record.kind} className="rounded border border-gray-200">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2">
        <FileText className="h-4 w-4 text-gray-500" />
        <span className="text-sm font-semibold text-gray-900">
          {record.kind} {record.number}
        </span>
        {record.status && <span className="text-xs text-gray-600">{sentence(record.status)}</span>}
        <Link href={record.url} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'ml-auto')}>
          <ExternalLink /> Open record
        </Link>
      </div>
      <dl className="grid gap-x-4 gap-y-2 px-3 py-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
        {record.amount !== null && (
          <div>
            <dt className="text-xs text-gray-500">Amount</dt>
            <dd className="text-sm font-semibold text-gray-900">{money(record.amount, record.currency)}</dd>
          </div>
        )}
        {record.facts.map((f) => (
          <div key={f.label} className={String(f.value).length > 60 ? 'col-span-full' : undefined}>
            <dt className="text-xs text-gray-500">{f.label}</dt>
            <dd className="break-words text-sm text-gray-900">{write(f.value, f.kind)}</dd>
          </div>
        ))}
      </dl>
      {record.lines.length > 0 && (
        <div className="overflow-x-auto border-t border-gray-200">
          <table className="of-table w-full text-sm">
            <thead>
              <tr>
                <th className="text-left">Item</th>
                <th className="text-right">Quantity</th>
                {priced && <th className="text-right">Price</th>}
                {priced && <th className="text-right">Total</th>}
              </tr>
            </thead>
            <tbody>
              {record.lines.map((l, i) => (
                <tr key={i}>
                  <td>{l.item || '—'}</td>
                  <td className="whitespace-nowrap text-right">
                    {l.quantity === null ? '—' : `${l.quantity.toLocaleString('en-IN')} ${l.unit ?? ''}`.trim()}
                  </td>
                  {priced && (
                    <td className="whitespace-nowrap text-right">{l.price === null ? '—' : money(l.price, record.currency)}</td>
                  )}
                  {priced && (
                    <td className="whitespace-nowrap text-right">{l.total === null ? '—' : money(l.total, record.currency)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StepRow({ step, current, closed }: { step: InboxStep; current: boolean; closed: boolean }) {
  const Icon = step.status === 'approved' ? CheckCircle2 : step.status === 'rejected' ? XCircle : Clock;
  const colour =
    step.status === 'approved'
      ? 'text-green-600'
      : step.status === 'rejected'
        ? 'text-red-600'
        : current && !closed
          ? 'text-amber-600'
          : 'text-gray-400';
  const state =
    step.status === 'pending' ? (closed ? 'Not needed' : current ? 'Waiting for a decision' : 'Not reached yet') : sentence(step.status);
  return (
    <li className="flex gap-2">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${colour}`} />
      <div className="min-w-0 text-sm">
        <p className="text-gray-900">
          <span className="font-medium">{step.approver}</span>
          {step.role && <span className="text-gray-500"> · {sentence(step.role)}</span>}
        </p>
        <p className="text-xs text-gray-600">
          {state}
          {step.decidedAt && `, ${dateTimeText(step.decidedAt)}`}
        </p>
        {step.delegatedFrom && (
          <p className="text-xs text-gray-600">
            Delegated by {step.delegatedFrom}
            {step.delegationReason && `: ${step.delegationReason}`}
          </p>
        )}
        {step.comments && <p className="mt-0.5 break-words text-gray-700">{step.comments}</p>}
      </div>
    </li>
  );
}

interface Props {
  item: InboxDetail;
  onAction: (action: InboxAction) => void;
  onFlag: () => void;
  /** Reads the item again, after a comment or an attachment. */
  onChanged: () => Promise<void> | void;
}

/** One request in full: who asks for what, the record behind it, its steps, files and comments. */
export default function ReadingPane({ item, onAction, onFlag, onChanged }: Props) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState<'' | 'reply' | 'file'>('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const due = dueText(item);
  const link = safeUrl(item.link);
  const closed = item.status !== 'pending';

  const run = async (what: 'reply' | 'file', work: () => Promise<unknown>) => {
    setBusy(what);
    setError('');
    try {
      await work();
      await onChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy('');
    }
  };

  const sendReply = async () => {
    if (!reply.trim() || busy) return;
    if (await run('reply', () => approvalService.addComment(item.key, reply.trim()))) setReply('');
  };

  const attach = async (file?: File) => {
    if (file && (await run('file', () => approvalService.uploadAttachment(item.key, file)))) {
      toast({ title: `${file.name} attached`, variant: 'success' });
    }
  };

  return (
    <article className="space-y-3 p-3" aria-label={item.subject}>
      <header>
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 break-words text-lg font-semibold text-gray-900">{item.subject}</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onFlag}
            aria-pressed={item.flagged}
            title={item.flagged ? 'Remove flag' : 'Flag'}
            aria-label={item.flagged ? 'Remove flag' : 'Flag'}
          >
            <Flag className={item.flagged ? 'fill-red-600 text-red-600' : ''} />
          </Button>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <Avatar name={item.requester} />
          <div className="min-w-0 text-sm">
            <p className="font-medium text-gray-900">{item.requester}</p>
            <p className="text-xs text-gray-600">{dateTimeText(item.receivedAt)}</p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`rounded px-1.5 py-0.5 font-medium ${STATUS[item.status].look}`}>{STATUS[item.status].text}</span>
          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-700">
            {[item.typeLabel, item.reference].filter(Boolean).join(' ')}
          </span>
          {(item.priority === 'high' || item.priority === 'critical') && (
            <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-800">
              {item.priority === 'critical' ? 'Urgent' : 'High priority'}
            </span>
          )}
          {due && (
            <span
              title={`Due ${dateTimeText(item.dueAt)}`}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${
                item.sla === 'breached' ? 'bg-red-50 text-red-800' : item.sla === 'warning' ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700'
              }`}
            >
              <Clock className="h-3 w-3" /> {due}
            </span>
          )}
          {item.amount !== null && !item.record && (
            <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium text-gray-900">{money(item.amount, item.currency)}</span>
          )}
        </div>
      </header>

      {(item.canDecide || item.canDelegate) && (
        <div className="flex flex-wrap items-center gap-2 border-y border-gray-200 py-2" role="group" aria-label="Decide">
          {item.canDecide && (
            <>
              <Button onClick={() => onAction('approve')}>
                <Check /> Approve
              </Button>
              <Button variant="outline" className="text-red-700" onClick={() => onAction('reject')}>
                <X /> Reject
              </Button>
              <Button variant="outline" onClick={() => onAction('send-back')}>
                <CornerUpLeft /> Send back
              </Button>
            </>
          )}
          {item.canDelegate && (
            <Button variant="outline" onClick={() => onAction('delegate')}>
              <Forward /> {item.canDecide ? 'Delegate' : 'Give to someone else'}
            </Button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </p>
      )}

      {item.description && item.description.trim() !== item.subject && (
        <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{item.description}</p>
      )}

      {item.record ? (
        <RecordCard record={item.record} />
      ) : (
        item.reference && (
          <p className="text-sm text-gray-600">
            Reference {item.reference}.{' '}
            {item.recordHidden
              ? 'Your role does not open this kind of record. Ask the requester for details in a comment.'
              : item.link
                ? ''
                : 'No record with this number is stored, so decide from the details and files here.'}
          </p>
        )
      )}
      {link && (
        <Link href={link} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <ExternalLink /> Open its page
        </Link>
      )}
      {item.project && (
        <p className="text-sm text-gray-700">
          Project:{' '}
          <Link href={item.project.url} className="text-primary-700 hover:underline">
            {[item.project.code, item.project.name].filter(Boolean).join(' ')}
          </Link>
        </p>
      )}

      <section aria-label="Approval steps">
        <Heading>Approval steps</Heading>
        <ol className="space-y-2">
          {item.steps.map((s, i) => (
            <StepRow key={i} step={s} current={s.stepNumber === item.step} closed={closed} />
          ))}
        </ol>
      </section>

      {item.source === 'approval' && (
        <>
          <section aria-label="Attachments">
            <Heading>Attachments</Heading>
            {item.files.length === 0 && <p className="text-sm text-gray-600">Nothing attached.</p>}
            <ul className="flex flex-wrap gap-2">
              {item.files.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!openUrl(AttachmentsService.resolveUrl(f.url))) setError(`${f.name} could not be opened.`);
                    }}
                    className="flex max-w-xs items-center gap-2 rounded border border-gray-200 px-2 py-1.5 text-left text-sm hover:bg-gray-50"
                  >
                    <Download className="h-4 w-4 shrink-0 text-gray-500" />
                    <span className="min-w-0 truncate">{f.name}</span>
                    <span className="shrink-0 text-xs text-gray-500">{fileSize(f.size)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {item.canComment && (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  className="hidden"
                  aria-label="File to attach"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void attach(file);
                  }}
                />
                <Button variant="outline" size="sm" className="mt-2" disabled={!!busy} onClick={() => fileInput.current?.click()}>
                  <Paperclip /> {busy === 'file' ? 'Uploading…' : 'Attach a file'}
                </Button>
              </>
            )}
          </section>

          <section aria-label="Conversation">
            <Heading>Conversation</Heading>
            {item.thread.length === 0 && <p className="text-sm text-gray-600">No comments yet.</p>}
            <ul className="space-y-2">
              {item.thread.map((c) => (
                <li key={c.id} className="flex gap-2">
                  <Avatar name={c.author} className="h-7 w-7" />
                  <div className="min-w-0 text-sm">
                    <p>
                      <span className="font-medium text-gray-900">{c.author}</span>{' '}
                      <span className="text-xs text-gray-500">{dateTimeText(c.at)}</span>
                    </p>
                    <p className="whitespace-pre-wrap break-words text-gray-800">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            {item.canComment && (
              <div className="mt-2">
                <textarea
                  aria-label="Reply"
                  placeholder="Ask a question or leave a comment"
                  rows={2}
                  maxLength={2000}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void sendReply();
                  }}
                  className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                />
                <Button size="sm" disabled={!reply.trim() || !!busy} onClick={sendReply}>
                  {busy === 'reply' ? 'Sending…' : 'Reply'}
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </article>
  );
}
