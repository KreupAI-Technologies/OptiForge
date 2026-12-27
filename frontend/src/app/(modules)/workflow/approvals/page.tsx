import ApprovalsMailbox from '@/components/workflow/inbox/ApprovalsMailbox';

/** The inbox on "All approvals" for administrators, and on their own requests for everyone else. */
export default function ApprovalsPage() {
  return <ApprovalsMailbox folder="all" otherwise="sent" />;
}
