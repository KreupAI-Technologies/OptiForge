'use client';

import { useParams } from 'next/navigation';
import { TicketEdit } from '@/components/support/tickets/TicketForm';

export default function TicketEditPage() {
  const params = useParams();
  return (
    <div className="p-3">
      <TicketEdit id={String(params?.id ?? '')} />
    </div>
  );
}
