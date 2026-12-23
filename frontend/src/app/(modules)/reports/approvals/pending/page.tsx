'use client';

import { DataGrid } from '@/components/data-grid';
import { dateText } from '@/lib/date-text';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Download, Clock, Loader2, AlertCircle } from 'lucide-react';
import { approvalService, type ApprovalRequest } from '@/services/ApprovalService';
import { exportReport } from '@/lib/report-export';

function slaColor(sla: string): string {
  if (sla === 'overdue') return 'bg-red-100 text-red-700 border-red-200';
  if (sla === 'due_soon') return 'bg-yellow-100 text-yellow-700 border-yellow-200';
  return 'bg-green-100 text-green-700 border-green-200';
}

export default function PendingApprovalsReport() {
  const [rows, setRows] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await approvalService.getApprovals({ status: 'pending' });
        if (!cancelled) setRows(Array.isArray(data) ? data : []);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load pending approvals');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const overdue = rows.filter((r) => r.slaStatus === 'overdue').length;

  return (
    <div className="p-3">
      <div className="flex justify-between items-center mb-2">
        <div>
          <h1 className="text-xl font-semibold mb-2">Pending Approvals</h1>
          <p className="text-gray-600">Requests awaiting a decision</p>
        </div>
        <Button variant="outline" onClick={() => exportReport('Pending Approvals', rows)}>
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-500">Pending</p>
          <p className="text-xl font-semibold text-blue-600">{loading ? '—' : rows.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-500">Overdue</p>
          <p className="text-xl font-semibold text-red-600">{loading ? '—' : overdue}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-2 text-gray-500 p-3">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Loading pending approvals…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Clock className="h-5 w-5 text-gray-300 mb-2" />
            <p className="text-gray-500 text-sm">No pending approvals.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Title</th>
                  <th>Requested By</th>
                  <th>Amount</th>
                  <th>Approver</th>
                  <th>Due</th>
                  <th>SLA</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium text-gray-900">{r.documentNumber}</td>
                    <td className="text-gray-600">{r.title}</td>
                    <td className="text-gray-600">{r.requestedBy}</td>
                    <td className="text-gray-900">
                      {r.amount !== undefined ? `${r.currency || ''} ${Number(r.amount).toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className="text-gray-600">{r.currentApprover}</td>
                    <td className="text-gray-600">
                      {r.dueDate ? dateText(r.dueDate, 'en-IN') : '—'}
                    </td>
                    <td>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium border ${slaColor(r.slaStatus)}`}>
                        {(r.slaStatus || '').replace('_', ' ')}
                      </span>
                    </td>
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
