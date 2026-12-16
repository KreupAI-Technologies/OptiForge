import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/cash/bank-reconciliation. */
export default function Page() {
  redirect('/finance/cash/bank-reconciliation');
}
