'use client';

import { ServiceRequestsBoard } from '@/components/after-sales-service/requests/ServiceRequestsBoard';

export default function ServiceRequestsPage() {
  return (
    <div className="p-3">
      <ServiceRequestsBoard preset="in_progress" />
    </div>
  );
}
