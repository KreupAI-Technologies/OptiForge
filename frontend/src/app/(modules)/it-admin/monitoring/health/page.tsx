'use client';

import { timeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { ItAdminService, SystemHealthDto } from '@/services/it-admin.service';
import { InstancesTable, StatusBadge } from '@/components/it-admin/ServerHealth';

const REFRESH_MS = 30_000;

export default function SystemHealthPage() {
  const [data, setData] = useState<SystemHealthDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await ItAdminService.getSystemHealth());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check system health');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const categories = data ? [...new Set((data.checks ?? []).map((c) => c.category))] : [];

  return (
    <div className="p-6 max-w-[1600px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-green-100 rounded-lg">
            <Activity className="w-6 h-6 text-green-700" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">System Health</h1>
            <p className="text-sm text-gray-600">
              Live checks of the platform and every backend instance. Refreshes every 30 seconds. System administrators only.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {data && (
            <span className="text-xs text-gray-500">Checked {timeText(data.checkedAt)}</span>
          )}
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Check now
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {data && (
        <>
          <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
            <span className="text-sm text-gray-700">Overall</span>
            <StatusBadge status={data.status} />
            <span className="text-sm text-gray-600">
              {(data.checks ?? []).filter((c) => c.status === 'healthy').length} of {(data.checks ?? []).length} checks healthy
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {categories.map((cat) => (
              <div key={cat} className="bg-white rounded-xl border border-gray-200 p-4">
                <h2 className="text-sm font-semibold text-gray-700 mb-2">{cat}</h2>
                <ul className="divide-y divide-gray-100">
                  {data.checks
                    .filter((c) => c.category === cat)
                    .map((c) => (
                      <li key={c.key} className="py-2 flex items-start gap-3">
                        <div className="w-24 shrink-0">
                          <StatusBadge status={c.status} />
                        </div>
                        <div className="flex-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-medium text-gray-900 text-sm">{c.name}</span>
                            <span className="text-sm text-gray-700 tabular-nums">{c.value}</span>
                          </div>
                          <p className="text-xs text-gray-500">{c.detail}</p>
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h2 className="text-sm font-semibold text-gray-700 mb-2">Backend instances</h2>
            <InstancesTable instances={data.instances} />
          </div>
        </>
      )}
    </div>
  );
}
