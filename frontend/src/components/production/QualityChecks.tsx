'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
        <div className="flex items-center gap-3">
          <ClipboardCheck className="h-5 w-5" />
          <div>
            <h2 className="text-base font-semibold">Quality Checks</h2>
            <p className="text-gray-600">Inspections and nonconformances</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => { inspections.reload(); ncrs.reload(); }}>
            <RefreshCw /> Refresh
          </Button>
          <Button variant="ghost" onClick={handleExportQualityReport}>
            <Download /> Export
          </Button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Inspections" value={(inspections.items ?? []).length} />
        <StatCard label="Awaiting approval" value={(inspections.items ?? []).filter((i: any) => i.status === 'Completed').length} />
        <StatCard label="Avg defect rate" value={avgDefect == null ? '—' : `${fmtNum(avgDefect, 2)}%`} />
        <StatCard label="Open NCRs" value={(ncrs.items ?? []).filter((n: any) => n.status !== 'closed').length} />
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', ...statuses].map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={`rounded px-1.5 py-0.5 text-xs ${filter === s ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
            {s === 'all' ? 'All' : s}
          </button>
        ))}
      </div>

      <LoadState loading={inspections.loading} error={inspections.error} empty={!rows.length} emptyText="No inspections." />
      {!inspections.loading && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <DataGrid emptyText={null}>
            <thead>
              <tr className="text-gray-500">
                <th>Inspection</th>
                <th>Item</th>
                <th>Type</th>
                <th>Accepted / rejected</th>
                <th>Defect rate</th>
                <th>Scheduled</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((i: any) => (
                <tr key={i.id}>
                  <td className="font-medium">{i.inspectionNumber}</td>
                  <td>{i.itemName}</td>
                  <td>{i.inspectionType}</td>
                  <td>{fmtNum(i.acceptedQuantity)} / {fmtNum(i.rejectedQuantity)}</td>
                  <td>{fmtNum(i.defectRate, 2)}%</td>
                  <td>{fmtDate(i.scheduledDate)}</td>
                  <td><StatusBadge status={i.status} /></td>
                  <td className="space-x-1 text-right">
                    {i.status === 'Completed' && (
                      <>
                        <Button size="sm" onClick={() => handleApproveInspection(i)} disabled={busy === i.id}>
                          <CheckCircle /> Approve
                        </Button>
                        <Button variant="destructive" size="sm" onClick={() => handleRejectInspection(i)} disabled={busy === i.id}>
                          <XCircle /> Reject
                        </Button>
                      </>
                    )}
                    {Number(i.rejectedQuantity ?? 0) > 0 && (
                      <Button variant="outline" size="sm" onClick={() => handleGenerateNCR(i)} disabled={busy === i.id}>
                        <FileWarning /> Raise NCR
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      )}
    </div>
  );
}
