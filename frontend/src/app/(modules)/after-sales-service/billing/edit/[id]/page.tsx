'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { InvoiceForm } from '@/components/after-sales-service/billing/InvoiceForm';
import { ServiceInvoice, serviceBilling } from '@/services/service-billing.service';

export default function EditServiceInvoicePage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [inv, setInv] = useState<ServiceInvoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    serviceBilling.get(id).then(setInv).catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      {error && <p className="text-red-600">{error}</p>}
      {inv && inv.status !== 'draft' && (
        <p className="text-amber-700">Only draft invoices can be edited. This invoice is {inv.status}.</p>
      )}
      {inv && inv.status === 'draft' && <InvoiceForm existing={inv} />}
    </div>
  );
}
