import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/accounting/general-ledger. */
export default function Page() {
  redirect('/finance/accounting/general-ledger');
}
