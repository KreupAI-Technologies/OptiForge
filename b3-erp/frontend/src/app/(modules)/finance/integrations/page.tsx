import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/integration. */
export default function Page() {
  redirect('/finance/integration');
}
