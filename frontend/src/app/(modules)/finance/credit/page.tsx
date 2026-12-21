import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/receivables/credit-management. */
export default function Page() {
  redirect('/finance/receivables/credit-management');
}
