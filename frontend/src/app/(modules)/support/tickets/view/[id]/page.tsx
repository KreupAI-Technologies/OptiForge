'use client';

import { useParams } from 'next/navigation';
import { TicketDetail } from '@/components/support/tickets/TicketDetail';

export default function TicketViewPage() {
  const params = useParams();
  return (
    <div className="bg-gray-50 min-h-screen">
      <TicketDetail id={String(params?.id ?? '')} />
    </div>
  );
}
