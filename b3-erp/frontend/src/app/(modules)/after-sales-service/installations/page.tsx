'use client';

import { InstallationsBoard } from '@/components/after-sales-service/installations/InstallationsBoard';

export default function InstallationsPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <InstallationsBoard preset="all" />
    </div>
  );
}
