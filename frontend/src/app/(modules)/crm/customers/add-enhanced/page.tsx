import { redirect } from 'next/navigation';

/** Old address of a second customer form; the customer form is at /crm/customers/add. */
export default function AddCustomerEnhancedPage() {
  redirect('/crm/customers/add');
}
