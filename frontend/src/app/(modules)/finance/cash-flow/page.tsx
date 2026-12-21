import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/cash/cash-flow-forecast. */
export default function Page() {
  redirect('/finance/cash/cash-flow-forecast');
}
