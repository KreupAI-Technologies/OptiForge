import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/accounting/periods. */
export default function Page() {
  redirect('/finance/accounting/periods');
}
