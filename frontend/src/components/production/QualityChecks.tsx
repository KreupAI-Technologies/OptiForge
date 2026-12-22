'use client';

import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Download, RefreshCw, CheckCircle, XCircle, FileWarning } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { LoadState, NoticeBar, StatCard, StatusBadge, fmtDate, fmtNum, useActionRunner, useApiList, avg } from './advanced/shared';

/**
 * Quality inspections from /quality/inspection with approve / reject, and
 * "Raise NCR" creating a production NCR from a failed inspection. GAP-23.
 */
export default function QualityChecks() {
  const inspections = useApiList(() => api.getInspections());
  const ncrs = useApiList(() => api.getNcrs());
  const [filter, setFilter] = useState<string>('all');
  const { notice, setNotice, busy, run } = useActionRunner(async () => {
    await Promise.all([inspections.reload(), ncrs.reload()]);
  });

  const rows = useMemo(
    () => (inspections.items ?? []).filter((i: any) => filter === 'all' || i.status === filter),
    [inspections.items, filter],
  );
  const statuses = useMemo(
    () => Array.from(new Set((inspections.items ?? []).map((i: any) => String(i.status)))).sort(),
    [inspections.items],
  );

  const handleExportQualityReport = () =>
    exportToCsv('quality-inspections', rows, [
      { key: 'inspectionNumber', label: 'Inspection' },
      { key: 'inspectionType', label: 'Type' },
      { key: 'itemCode', label: 'Item code' },
      { key: 'itemName', label: 'Item' },
      { key: 'status', label: 'Status' },
      { key: 'result', label: 'Result' },
      { key: 'sampleSize', label: 'Sample' },
      { key: 'acceptedQuantity', label: 'Accepted' },
      { key: 'rejectedQuantity', label: 'Rejected' },
      { key: 'defectRate', label: 'Defect rate %' },
      { key: 'scheduledDate', label: 'Scheduled' },
    ]);

  const handleApproveInspection = (i: any) => run(i.id, () => api.approveInspection(i.id), `${i.inspectionNumber} approved.`);

  const handleRejectInspection = (i: any) => {
    const reason = window.prompt(`Reason for rejecting ${i.inspectionNumber}?`, '');
    if (!reason) return;
    run(i.id, () => api.rejectInspection(i.id, reason), `${i.inspectionNumber} rejected.`);
  };

  const handleGenerateNCR = (i: any) =>
    run(
      i.id,
      () =>
        api.createNcr({
          ncrNumber: `NCR-${i.inspectionNumber}`,
          title: `Nonconformance from inspection ${i.inspectionNumber}`,
          productCode: i.itemCode,
          productName: i.itemName,
          quantityAffected: Number(i.rejectedQuantity ?? 0),
          detectedBy: i.inspectedByName ?? null,
          detectedDate: new Date().toISOString().slice(0, 10),
          detectedStage: String(i.inspectionType ?? 'in-process'),
          severity: Number(i.defectRate ?? 0) > 5 ? 'major' : 'minor',
          status: 'open',
          description: `Raised from inspection ${i.inspectionNumber}: ${fmtNum(i.totalDefects)} defects, defect rate ${fmtNum(i.defectRate, 2)}%.`,
        }),
      `NCR raised for ${i.inspectionNumber}.`,
    );

  const avgDefect = avg((inspections.items ?? []).map((i: any) => i.defectRate));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-green-600 to-emerald-600 p-3 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <ClipboardCheck className="h-8 w-8" />
          <div>
            <h2 className="text-2xl font-bold">Quality Checks</h2>
            <p className="text-green-100">Inspections and nonconformances</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { inspections.reload(); ncrs.reload(); }} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExportQualityReport} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Inspections" value={(inspections.items ?? []).length} />
        <StatCard label="Awaiting approval" value={(inspections.items ?? []).filter((i: any) => i.status === 'Completed').length} />
        <StatCard label="Avg defect rate" value={avgDefect == null ? '—' : `${fmtNum(avgDefect, 2)}%`} />
        <StatCard label="Open NCRs" value={(ncrs.items ?? []).filter((n: any) => n.status !== 'closed').length} />
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', ...statuses].map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={`rounded-full px-3 py-1 text-xs ${filter === s ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
            {s === 'all' ? 'All' : s}
          </button>
        ))}
      </div>

      <LoadState loading={inspections.loading} error={inspections.error} empty={!rows.length} emptyText="No inspections." />
      {!inspections.loading && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-gray-500">
                <th className="p-2">Inspection</th>
                <th className="p-2">Item</th>
                <th className="p-2">Type</th>
                <th className="p-2">Accepted / rejected</th>
                <th className="p-2">Defect rate</th>
                <th className="p-2">Scheduled</th>
                <th className="p-2">Status</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((i: any) => (
                <tr key={i.id} className="border-b border-gray-100">
                  <td className="p-2 font-medium">{i.inspectionNumber}</td>
                  <td className="p-2">{i.itemName}</td>
                  <td className="p-2">{i.inspectionType}</td>
                  <td className="p-2">{fmtNum(i.acceptedQuantity)} / {fmtNum(i.rejectedQuantity)}</td>
                  <td className="p-2">{fmtNum(i.defectRate, 2)}%</td>
                  <td className="p-2">{fmtDate(i.scheduledDate)}</td>
                  <td className="p-2"><StatusBadge status={i.status} /></td>
                  <td className="space-x-1 whitespace-nowrap p-2 text-right">
                    {i.status === 'Completed' && (
                      <>
                        <button onClick={() => handleApproveInspection(i)} disabled={busy === i.id} className="inline-flex items-center gap-1 rounded bg-green-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                          <CheckCircle className="h-3 w-3" /> Approve
                        </button>
                        <button onClick={() => handleRejectInspection(i)} disabled={busy === i.id} className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </>
                    )}
                    {Number(i.rejectedQuantity ?? 0) > 0 && (
                      <button onClick={() => handleGenerateNCR(i)} disabled={busy === i.id} className="inline-flex items-center gap-1 rounded border border-amber-300 px-2 py-1 text-xs text-amber-800 disabled:opacity-50">
                        <FileWarning className="h-3 w-3" /> Raise NCR
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
