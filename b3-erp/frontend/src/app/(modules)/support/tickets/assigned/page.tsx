'use client';

import { TicketsBoard } from '@/components/support/tickets/TicketsBoard';

export default function AssignedTicketsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <TicketsBoard preset="assigned" />
    </div>
  );
}
