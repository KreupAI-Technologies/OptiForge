import { redirect } from 'next/navigation';

/** The Customer 360 view lives under CRM > Customers. */
export default function Customer360ViewPage() {
  redirect('/crm/customers/360');
}
