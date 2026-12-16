import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/receivables. */
export default function Page() {
  redirect('/finance/receivables');
}
