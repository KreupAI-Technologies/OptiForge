import { redirect } from 'next/navigation';

/** Automation rules live in one place: Workflow > Automation. */
export default function AutomationRedirect() {
  redirect('/workflow/automation');
}
