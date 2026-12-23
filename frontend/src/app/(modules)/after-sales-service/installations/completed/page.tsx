'use client';

import { InstallationsBoard } from '@/components/after-sales-service/installations/InstallationsBoard';

export default function CompletedInstallationsPage() {
  return (
    <div className="p-3">
      <InstallationsBoard preset="completed" />
    </div>
  );
}
