'use client';

import { ServiceRequestsBoard } from '@/components/after-sales-service/requests/ServiceRequestsBoard';

export default function ServiceRequestsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <ServiceRequestsBoard preset="in_progress" />
    </div>
  );
}
