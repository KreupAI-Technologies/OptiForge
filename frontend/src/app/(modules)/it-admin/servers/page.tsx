'use client';

import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Server } from 'lucide-react';
import { ItAdminService, ServerInstanceDto } from '@/services/it-admin.service';
import { InstancesTable } from '@/components/it-admin/ServerHealth';

export default function ServersPage() {
  const [instances, setInstances] = useState<ServerInstanceDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setInstances(await ItAdminService.getServerInstances());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the servers');
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="p-3 max-w-[1600px] space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Server Status</h1>
            <p className="text-sm text-gray-600">
              Backend instances that reported in the last 24 hours. Database, Redis and other checks are on{' '}
              <Link href="/it-admin/monitoring/health" className="text-blue-600 hover:underline">
                System Health
              </Link>
              .
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => void load()}
        >
          <RefreshCw /> Refresh
        </Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        {instances ? <InstancesTable instances={instances} /> : !error && <p className="text-sm text-gray-500">Loading...</p>}
      </div>
    </div>
  );
}
