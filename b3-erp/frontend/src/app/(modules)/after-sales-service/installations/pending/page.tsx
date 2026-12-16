'use client';

import { InstallationsBoard } from '@/components/after-sales-service/installations/InstallationsBoard';

export default function PendingInstallationsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <InstallationsBoard preset="pending" />
    </div>
  );
}
