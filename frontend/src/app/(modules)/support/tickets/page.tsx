'use client';

import { TicketsBoard } from '@/components/support/tickets/TicketsBoard';

export default function SupportTicketsPage() {
  return (
    <div className="p-3">
      <TicketsBoard preset="all" />
    </div>
  );
}
