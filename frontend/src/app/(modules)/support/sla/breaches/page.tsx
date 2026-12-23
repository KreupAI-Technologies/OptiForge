'use client';

import { TicketsBoard } from '@/components/support/tickets/TicketsBoard';

export default function SlaBreachesPage() {
  return (
    <div className="p-3">
      <TicketsBoard preset="breached" />
    </div>
  );
}
