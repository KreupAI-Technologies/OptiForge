'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Customer360Unified } from '@/components/crm/Customer360Unified';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';

function Workspace() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    customer360Service
      .customers()
      .then((list) => setCustomers([...list].sort((a, b) => (a.customerName ?? '').localeCompare(b.customerName ?? ''))))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customer 360°</h1>
          <p className="text-sm text-gray-600">Profile, pipeline, orders, invoices, service and every interaction in one place</p>
        </div>
        <select
          aria-label="Customer"
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm min-w-[18rem]"
          value={id ?? ''}
          onChange={(e) => router.push(e.target.value ? `/crm/customers/360?id=${e.target.value}` : '/crm/customers/360')}
        >
          <option value="">Select a customer…</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.customerName}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {id ? (
        <Customer360Unified customerId={id} />
      ) : (
        <div className="bg-white border rounded-lg p-10 text-center text-sm text-gray-500">
          Pick a customer to see their complete picture.
        </div>
      )}
    </div>
  );
}

export default function Customer360Page() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}>
        <Workspace />
      </Suspense>
    </div>
  );
}
