import { redirect } from 'next/navigation';

/**
 * The configurable stage list here was never used: an estimate goes draft ->
 * pending approval -> approved or rejected, and is approved by someone other
 * than its author. Pending estimates are worked from the approvals queue.
 */
export default function EstimationWorkflowSettingsPage() {
  redirect('/estimation/workflow/pending');
}
