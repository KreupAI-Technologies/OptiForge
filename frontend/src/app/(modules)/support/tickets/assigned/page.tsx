'use client';

import { TicketsBoard } from '@/components/support/tickets/TicketsBoard';

export default function AssignedTicketsPage() {
  return (
    <div className="p-3">
      <TicketsBoard preset="assigned" />
    </div>
  );
}
