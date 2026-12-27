'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { workflowInboxService, type InboxAction, type InboxItem } from '@/services/workflow-inbox.service';

const WORDS: Record<InboxAction, { title: string; button: string; label: string; hint: string }> = {
  approve: {
    title: 'Approve',
    button: 'Approve',
    label: 'Note (optional)',
    hint: 'Goes to the next approver, or closes the request when you are the last one.',
  },
  reject: {
    title: 'Reject',
    button: 'Reject',
    label: 'Reason',
    hint: 'Closes the request. The requester sees your reason.',
  },
  'send-back': {
    title: 'Send back',
    button: 'Send back',
    label: 'What has to change',
    hint: 'Closes this request, so the requester can correct it and ask again.',
  },
  delegate: {
    title: 'Delegate',
    button: 'Delegate',
    label: 'Note (optional)',
    hint: 'The person you choose decides instead of you.',
  },
};

interface Props {
  action: InboxAction;
  items: Pick<InboxItem, 'key' | 'subject'>[];
  onClose: () => void;
  /** Resolves when the decision is stored; a rejection keeps the dialog open and shows the message. */
  onSubmit: (comment: string, toUserId?: string) => Promise<void>;
}

/** Asks for the reason, note or person a decision needs, for one item or many. */
export default function DecisionDialog({ action, items, onClose, onSubmit }: Props) {
  const words = WORDS[action];
  const [comment, setComment] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (action !== 'delegate') return;
    workflowInboxService
      .people()
      .then(setPeople)
      .catch(() => setError('The list of people could not be loaded. Close this and try again.'));
  }, [action]);

  const needsReason = action === 'reject' || action === 'send-back';
  const ready = action === 'delegate' ? !!toUserId : !needsReason || !!comment.trim();

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(comment.trim(), toUserId || undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {words.title} {items.length > 1 ? `${items.length} requests` : 'request'}
          </DialogTitle>
          <DialogDescription>{words.hint}</DialogDescription>
        </DialogHeader>
        <ul className="max-h-28 overflow-y-auto rounded border border-gray-200 bg-gray-50 px-2 py-1 text-sm text-gray-800">
          {items.map((i) => (
            <li key={i.key} className="truncate py-0.5">
              {i.subject}
            </li>
          ))}
        </ul>
        {action === 'delegate' && (
          <label className="block text-sm font-medium text-gray-700">
            Delegate to
            <select
              value={toUserId}
              onChange={(e) => setToUserId(e.target.value)}
              className="mt-1 h-8 w-full rounded border border-gray-300 px-2 text-sm font-normal"
            >
              <option value="">{people ? 'Choose a person' : 'Loading…'}</option>
              {people?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-sm font-medium text-gray-700">
          {words.label}
          <textarea
            autoFocus={action !== 'delegate'}
            rows={3}
            maxLength={2000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void submit();
            }}
            className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm font-normal"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={action === 'reject' ? 'destructive' : 'default'} onClick={submit} disabled={!ready || busy}>
            {busy ? 'Saving…' : words.button}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
