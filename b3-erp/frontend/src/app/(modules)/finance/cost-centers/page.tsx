import { redirect } from 'next/navigation';

/** Old route: the page lives at /finance/costing/cost-centers. */
export default function Page() {
  redirect('/finance/costing/cost-centers');
}
