'use client';

import { useParams } from 'next/navigation';
import { InvoiceDetail } from '@/components/after-sales-service/billing/InvoiceDetail';

export default function ServiceInvoiceViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <InvoiceDetail id={id} />
    </div>
  );
}
