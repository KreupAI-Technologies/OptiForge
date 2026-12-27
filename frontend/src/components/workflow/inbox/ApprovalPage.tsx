'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { workflowInboxService, type InboxAction, type InboxDetail } from '@/services/workflow-inbox.service';
import DecisionDialog from './DecisionDialog';
import ReadingPane from './ReadingPane';

/** The same view as the inbox's preview, for links from notifications, mails and other screens. */
export default function ApprovalPage({ reference }: { reference: string }) {
  const [item, setItem] = useState<InboxDetail | null>(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState<InboxAction | null>(null);

  const read = useCallback(async (ref: string) => {
    try {
      const next = await workflowInboxService.detail(ref);
      setItem(next);
      setError('');
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This approval could not be opened.');
      return null;
    }
  }, []);

  useEffect(() => {
    void read(reference).then((next) => {
      if (next?.unread) void workflowInboxService.mark([next.key], { read: true }).catch(() => undefined);
    });
  }, [read, reference]);

  const flag = async (on: InboxDetail) => {
    try {
      await workflowInboxService.mark([on.key], { flagged: !on.flagged });
      await read(on.key);
    } catch (e) {
      toast({ title: 'The flag was not saved', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    }
  };

  return (
    <div className="px-3 pb-3">
      <div className="flex flex-wrap items-center gap-2 pb-2">
        <h1 className="text-xl font-semibold text-gray-900">Approval {item ? item.reference : ''}</h1>
        <Link href="/workflow/inbox" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <ArrowLeft /> Inbox
        </Link>
      </div>
      <div className="max-w-4xl rounded-lg border border-gray-200 bg-white">
        {error ? (
          <div role="alert" className="p-3 text-sm text-red-800">
            <p>{error}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => read(reference)}>
              Try again
            </Button>
          </div>
        ) : item ? (
          <ReadingPane item={item} onAction={setAction} onFlag={() => flag(item)} onChanged={async () => void (await read(item.key))} />
        ) : (
          <p className="p-3 text-sm text-gray-600">Loading…</p>
        )}
      </div>
      {action && item && (
        <DecisionDialog
          action={action}
          items={[item]}
          onClose={() => setAction(null)}
          onSubmit={async (comment, toUserId) => {
            const result = await workflowInboxService.act([item.key], action, comment || undefined, toUserId);
            if (result.failed.length) throw new Error(result.failed[0].message);
            setAction(null);
            toast({ title: 'Your decision is saved', variant: 'success' });
            await read(item.key);
          }}
        />
      )}
    </div>
  );
}
