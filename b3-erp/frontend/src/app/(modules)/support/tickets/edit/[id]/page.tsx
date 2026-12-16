'use client';

import { useParams } from 'next/navigation';
import { TicketEdit } from '@/components/support/tickets/TicketForm';

export default function TicketEditPage() {
  const params = useParams();
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <TicketEdit id={String(params?.id ?? '')} />
    </div>
  );
}
