'use client';

import { DataGrid } from '@/components/data-grid';
import { dateText } from '@/lib/date-text';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Download, Factory, Loader2, AlertCircle } from 'lucide-react';
import { fetchReportRows } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

interface WorkOrderRow {
  woNumber?: string;
  product?: string;
  quantity?: number;
  progress?: number;
  status?: string;
  dueDate?: string;
  workcenter?: string;
  [key: string]: unknown;
}

export default function ActiveWorkOrdersReport() {
  const [rows, setRows] = useState<WorkOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchReportRows<WorkOrderRow>('production.active-wo');
        if (!cancelled) setRows(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load report');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="p-3">
      <div className="flex justify-between items-center mb-2">
        <div>
          <h1 className="text-xl font-semibold mb-2">Active Work Orders</h1>
          <p className="text-gray-600">Work orders currently in progress</p>
        </div>
        <Button variant="outline" onClick={() => exportReport('Active Work Orders', rows)}>
          <Download className="mr-2 h-4 w-4" />
          Export
        </Button>
      </div>

      {error && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <p className="text-sm text-gray-500">Active Work Orders</p>
        <p className="text-xl font-semibold text-red-600">{loading ? '—' : rows.length}</p>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-2 text-gray-500 p-3">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Loading active work orders…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Factory className="h-5 w-5 text-gray-300 mb-2" />
            <p className="text-gray-500 text-sm">No active work orders.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>WO #</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th>Due</th>
                  <th>Workcenter</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="font-medium text-gray-900">{r.woNumber || '—'}</td>
                    <td className="text-gray-600">{r.product || '—'}</td>
                    <td className="text-gray-900">{r.quantity ?? '—'}</td>
                    <td className="text-gray-600">
                      {r.progress !== undefined ? `${r.progress}%` : '—'}
                    </td>
                    <td className="text-gray-600">{r.status || '—'}</td>
                    <td className="text-gray-600">
                      {r.dueDate ? dateText(r.dueDate, 'en-IN') : '—'}
                    </td>
                    <td className="text-gray-600">{r.workcenter || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    </div>
  );
}
