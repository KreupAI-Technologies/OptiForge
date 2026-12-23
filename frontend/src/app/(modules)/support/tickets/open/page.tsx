'use client';

import { TicketsBoard } from '@/components/support/tickets/TicketsBoard';

export default function OpenTicketsPage() {
  return (
    <div className="p-3">
      <TicketsBoard preset="open" />
    </div>
  );
}
