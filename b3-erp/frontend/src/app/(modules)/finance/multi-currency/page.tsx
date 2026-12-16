import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/currency/management. */
export default function Page() {
  redirect('/finance/currency/management');
}
