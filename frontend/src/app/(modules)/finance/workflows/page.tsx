import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/automation/workflows. */
export default function Page() {
  redirect('/finance/automation/workflows');
}
