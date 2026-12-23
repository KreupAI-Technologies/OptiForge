'use client';

import { useParams } from 'next/navigation';
import { InvoiceDetail } from '@/components/after-sales-service/billing/InvoiceDetail';

export default function ServiceInvoiceViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-3">
      <InvoiceDetail id={id} />
    </div>
  );
}
