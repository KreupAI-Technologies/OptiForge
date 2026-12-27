import ApprovalsMailbox from '@/components/workflow/inbox/ApprovalsMailbox';

/** The inbox on the company queue for administrators, and on what waits for them for everyone else. */
export default function PendingApprovalsPage() {
  return <ApprovalsMailbox folder="queue" otherwise="inbox" />;
}
