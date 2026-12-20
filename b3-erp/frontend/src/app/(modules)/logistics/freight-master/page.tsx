import { redirect } from 'next/navigation';

// Freight rates are kept per carrier (carrier rate cards); the old stand-alone
// freight master read per-shipment charges as if they were rates.
export default function FreightMasterPage() {
  redirect('/logistics/carriers/rates');
}
