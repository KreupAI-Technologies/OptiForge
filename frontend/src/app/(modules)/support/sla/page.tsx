'use client';

import { SupportSlaDashboard } from '@/components/support/tickets/SupportSlaDashboard';

export default function SlaPage() {
  return (
    <div className="p-3">
      <SupportSlaDashboard view="overview" />
    </div>
  );
}
