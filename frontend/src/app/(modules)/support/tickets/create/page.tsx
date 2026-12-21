'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { TicketForm } from '@/components/support/tickets/TicketForm';

function Form() {
  const params = useSearchParams();
  return <TicketForm presetCustomerId={params.get('customerId')} />;
}

export default function CreateTicketPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}>
        <Form />
      </Suspense>
    </div>
  );
}
