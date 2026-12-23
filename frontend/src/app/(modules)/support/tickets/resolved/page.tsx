'use client';

import { TicketsBoard } from '@/components/support/tickets/TicketsBoard';

export default function ResolvedTicketsPage() {
  return (
    <div className="p-3">
      <TicketsBoard preset="resolved" />
    </div>
  );
}
