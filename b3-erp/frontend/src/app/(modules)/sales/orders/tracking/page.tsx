'use client';

import React, { useState } from 'react';
import OrdersByStatus from '@/components/sales/OrdersByStatus';
import { FulfilmentOrder, SalesFulfilmentService, TimelineEntry } from '@/services/sales-fulfilment.service';

function Timeline({ order }: { order: FulfilmentOrder }) {
  const [entries, setEntries] = useState<TimelineEntry[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && !entries) {
      try {
        setEntries(await SalesFulfilmentService.timeline(order.id));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load tracking');
      }
    }
  };

  return (
    <div className="pt-2">
      <button type="button" onClick={toggle} className="text-xs text-blue-700 hover:underline">
        {open ? 'Hide history' : 'Show history'}
      </button>
      {open && (
        <ol className="mt-2 border-l border-gray-200 pl-3 space-y-1">
          {error && <li className="text-xs text-red-600">{error}</li>}
          {!error && !entries && <li className="text-xs text-gray-500">Loading…</li>}
          {entries?.map((e, i) => (
            <li key={i} className="text-xs text-gray-700">
              <span className="text-gray-500">{String(e.date).slice(0, 10)}</span> · {e.description}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function OrderTrackingPage() {
  return (
    <OrdersByStatus
      title="Order Tracking"
      subtitle="Every open order and where it stands, from confirmation to delivery"
      statuses={[
        'confirmed',
        'approved',
        'handover_pending',
        'handover_accepted',
        'in_production',
        'ready_for_dispatch',
        'shipped',
        'delivered',
      ]}
      emptyText="No open orders."
      showShipping
      renderDetail={(o) => <Timeline order={o} />}
    />
  );
}
