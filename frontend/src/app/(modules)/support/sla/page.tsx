'use client';

import { SupportSlaDashboard } from '@/components/support/tickets/SupportSlaDashboard';

export default function SlaPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <SupportSlaDashboard view="overview" />
    </div>
  );
}
