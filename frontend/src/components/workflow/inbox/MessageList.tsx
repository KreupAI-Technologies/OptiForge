'use client';

import { Fragment } from 'react';
import { AlertCircle, Check, Flag, MessageSquare, Paperclip, X } from 'lucide-react';
import type { InboxAction, InboxItem, InboxSort } from '@/services/workflow-inbox.service';
import { dayGroup, dueText, money, shortTime } from './inbox-text';

interface Props {
  items: InboxItem[];
  sort: InboxSort;
  openKey: string | null;
  checked: ReadonlySet<string>;
  /** Wide rows, for a list without a pane beside it. */
  wide: boolean;
  onOpen: (item: InboxItem) => void;
  onCheck: (key: string, range: boolean) => void;
  onFlag: (item: InboxItem) => void;
  onAction: (action: InboxAction, item: InboxItem) => void;
}

const QUICK = 'inline-flex h-5 w-6 items-center justify-center rounded hover:bg-gray-200';

/** The lines of a folder, under day headings when they run by date. */
export default function MessageList({ items, sort, openKey, checked, wide, onOpen, onCheck, onFlag, onAction }: Props) {
  const byDay = sort === 'newest' || sort === 'oldest';
  return (
    <ul aria-label="Requests">
      {items.map((item, i) => {
        const group = byDay ? dayGroup(item.receivedAt) : '';
        const starts = byDay && (i === 0 || dayGroup(items[i - 1].receivedAt) !== group);
        const due = dueText(item);
        const isOpen = item.key === openKey;
        const isChecked = checked.has(item.key);
        const urgent = item.status === 'pending' && (item.priority === 'high' || item.priority === 'critical');
        return (
          <Fragment key={item.key}>
            {starts && (
              <li className="border-b border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-600">{group}</li>
            )}
            <li
              data-key={item.key}
              className={`group relative flex border-b border-gray-100 border-l-[3px] ${
                isOpen || isChecked ? 'bg-primary-50' : 'hover:bg-gray-50'
              } ${item.unread ? 'border-l-primary-600' : 'border-l-transparent'}`}
            >
              <label className="flex cursor-pointer items-start pb-2 pl-2 pr-1 pt-2.5">
                <input
                  type="checkbox"
                  checked={isChecked}
                  aria-label={`Select ${item.subject}`}
                  onClick={(e) => onCheck(item.key, e.shiftKey)}
                  onChange={() => undefined}
                  className="h-4 w-4 accent-primary-600"
                />
              </label>
              <button
                type="button"
                aria-current={isOpen}
                onClick={() => onOpen(item)}
                className={`min-w-0 flex-1 py-2 pl-1 pr-3 text-left text-sm ${wide ? 'lg:grid lg:grid-cols-[11rem_1fr_auto] lg:items-center lg:gap-3' : ''}`}
              >
                <span className="flex items-center gap-2">
                  <span className={`min-w-0 flex-1 truncate ${item.unread ? 'font-semibold text-gray-900' : 'text-gray-800'}`}>
                    {item.unread && <span className="sr-only">Unread. </span>}
                    {item.requester}
                  </span>
                  <span className={`shrink-0 text-xs ${item.unread ? 'font-semibold text-primary-700' : 'text-gray-500'} ${wide ? 'lg:hidden' : ''}`}>
                    {shortTime(item.receivedAt)}
                  </span>
                </span>
                <span className="block min-w-0">
                  <span className="flex items-center gap-1">
                    {urgent && (
                      <AlertCircle
                        className="h-3.5 w-3.5 shrink-0 text-red-600"
                        aria-label={item.priority === 'critical' ? 'Urgent' : 'High priority'}
                      />
                    )}
                    <span className={`truncate ${item.unread ? 'font-semibold text-primary-800' : 'text-gray-900'}`}>{item.subject}</span>
                  </span>
                  <span className="block truncate text-xs text-gray-600">
                    {item.preview ?? [item.typeLabel, item.reference].filter(Boolean).join(' ')}
                  </span>
                </span>
                <span className={`mt-0.5 flex items-center gap-2 text-xs text-gray-600 ${wide ? 'lg:group-focus-within:invisible lg:group-hover:invisible' : ''}`}>
                  {item.preview && <span className="truncate">{[item.typeLabel, item.reference].filter(Boolean).join(' ')}</span>}
                  {item.amount !== null && <span className="shrink-0 font-medium text-gray-800">{money(item.amount, item.currency)}</span>}
                  {item.status !== 'pending' && (
                    <span className={item.status === 'approved' ? 'text-green-700' : item.status === 'rejected' ? 'text-red-700' : ''}>
                      {item.status === 'approved' ? 'Approved' : item.status === 'rejected' ? 'Rejected' : 'Cancelled'}
                    </span>
                  )}
                  {due && (
                    <span className={`shrink-0 ${item.sla === 'breached' ? 'text-red-700' : item.sla === 'warning' ? 'text-amber-700' : ''}`}>
                      {due}
                    </span>
                  )}
                  <span className="ml-auto flex shrink-0 items-center gap-1.5 text-gray-500">
                    {item.attachments > 0 && <Paperclip className="h-3.5 w-3.5" aria-label="Has attachments" />}
                    {item.comments > 0 && (
                      <span className="inline-flex items-center gap-0.5" title={`${item.comments} comments`}>
                        <MessageSquare className="h-3.5 w-3.5" /> {item.comments}
                      </span>
                    )}
                    {item.flagged && <Flag className="h-3.5 w-3.5 fill-red-600 text-red-600" aria-label="Flagged" />}
                    {wide && <span className="hidden w-14 text-right lg:inline">{shortTime(item.receivedAt)}</span>}
                  </span>
                </span>
              </button>
              <span className={`absolute right-2 hidden rounded border border-gray-200 bg-white shadow-sm group-focus-within:flex group-hover:flex max-sm:!hidden ${wide ? 'top-1 lg:top-3.5' : 'top-1'}`}>
                {item.canDecide && (
                  <>
                    <button type="button" title="Approve" aria-label={`Approve ${item.subject}`} onClick={() => onAction('approve', item)} className={`${QUICK} text-green-700`}>
                      <Check className="h-4 w-4" />
                    </button>
                    <button type="button" title="Reject" aria-label={`Reject ${item.subject}`} onClick={() => onAction('reject', item)} className={`${QUICK} text-red-700`}>
                      <X className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  title={item.flagged ? 'Remove flag' : 'Flag'}
                  aria-label={`${item.flagged ? 'Remove flag from' : 'Flag'} ${item.subject}`}
                  onClick={() => onFlag(item)}
                  className={`${QUICK} text-gray-600`}
                >
                  <Flag className="h-4 w-4" />
                </button>
              </span>
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
}
