'use client';

import { InstallationsBoard } from '@/components/after-sales-service/installations/InstallationsBoard';

export default function InstallationsPage() {
  return (
    <div className="p-3">
      <InstallationsBoard preset="all" />
    </div>
  );
}
