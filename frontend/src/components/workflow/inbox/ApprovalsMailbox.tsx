'use client';

import { useAuth } from '@/context/AuthContext';
import type { InboxFolder } from '@/services/workflow-inbox.service';
import Mailbox from './Mailbox';

/** The inbox opened on a folder that only administrators have; everyone else gets `otherwise`. */
export default function ApprovalsMailbox({ folder, otherwise }: { folder: InboxFolder; otherwise: InboxFolder }) {
  const { user, hasPermission } = useAuth();
  if (!user) return <p className="p-3 text-sm text-gray-600">Loading…</p>;
  return <Mailbox initialFolder={user.isSystemAdmin || hasPermission('ADMIN_VIEW') ? folder : otherwise} />;
}
