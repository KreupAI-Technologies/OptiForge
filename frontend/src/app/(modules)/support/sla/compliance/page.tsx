'use client';

import { SupportSlaDashboard } from '@/components/support/tickets/SupportSlaDashboard';

export default function SlaCompliancePage() {
  return (
    <div className="p-3">
      <SupportSlaDashboard view="compliance" />
    </div>
  );
}
