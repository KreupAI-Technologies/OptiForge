'use client';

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
    <div className="p-6 max-w-[1600px] space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-cyan-100 rounded-lg">
            <Server className="w-6 h-6 text-cyan-700" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Server Status</h1>
            <p className="text-sm text-gray-600">
              Backend instances that reported in the last 24 hours. Database, Redis and other checks are on{' '}
              <Link href="/it-admin/monitoring/health" className="text-blue-600 hover:underline">
                System Health
              </Link>
              .
            </p>
          </div>
        </div>
        <button
          onClick={() => void load()}
          className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        {instances ? <InstancesTable instances={instances} /> : !error && <p className="text-sm text-gray-500">Loading...</p>}
      </div>
    </div>
  );
}
