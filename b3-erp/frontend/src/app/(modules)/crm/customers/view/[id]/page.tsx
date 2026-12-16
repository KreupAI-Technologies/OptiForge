'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Customer360Unified } from '@/components/crm/Customer360Unified';

/** Customer detail: the unified Customer 360 view of one customer. */
export default function CustomerViewPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  return (
    <div className="p-4 bg-gray-50 min-h-screen space-y-3">
      <Link href="/crm/customers" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
        <ArrowLeft className="h-4 w-4" /> Customers
      </Link>
      {id && <Customer360Unified customerId={id} />}
    </div>
  );
}
