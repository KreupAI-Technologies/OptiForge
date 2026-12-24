'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle, Printer, Send, Upload, XCircle } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';
import { printCurrentView } from '@/lib/export';
import { currencySign } from '@/lib/currency';

const errorText = (err: unknown, fallback: string) =>
  (err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : fallback);

const money = (n: unknown) =>
  `${currencySign()}${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * One stock adjustment with its lines and the approval workflow:
 * Draft -> Submitted -> Approved -> Posted (stock moves) or Rejected.
 */
export default function StockAdjustmentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [adjustment, setAdjustment] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setAdjustment(await inventoryService.getStockAdjustment(id));
    } catch (err) {
      setError(errorText(err, 'Failed to load the adjustment'));
      setAdjustment(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setRejecting(false);
      await load();
    } catch (err) {
      setError(errorText(err, 'The action failed'));
    } finally {
      setBusy(false);
    }
  };

  if (loading || !adjustment) {
    return (
      <div className="w-full p-3">
        <button onClick={() => router.back()} className="mb-2 flex items-center gap-2 text-gray-600">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="rounded-lg border bg-white py-6 text-center text-gray-500">
          {loading ? 'Loading adjustment...' : error ?? 'Adjustment not found.'}
        </div>
      </div>
    );
  }

  const status: string = adjustment.status;
  const lines: any[] = adjustment.lines ?? [];

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <button onClick={() => router.back()} className="mb-2 flex items-center gap-2 text-gray-600">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <h1 className="text-xl font-semibold text-gray-900">
            Adjustment {adjustment.adjustmentNumber}{' '}
            <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700">{status}</span>
          </h1>
          <p className="mt-1 text-gray-600">
            {adjustment.adjustmentType} · {adjustment.warehouseName || adjustment.warehouseId} ·{' '}
            {String(adjustment.adjustmentDate ?? '').split('T')[0]}
            {adjustment.referenceNumber ? ` · ${adjustment.referenceType} ${adjustment.referenceNumber}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={printCurrentView}>
            <Printer /> Print
          </Button>
          {(status === 'Draft' || status === 'Rejected') && (
            <Button
              disabled={busy}
              onClick={() => run(() => inventoryService.submitStockAdjustment(id))}
            >
              <Send /> Submit for Approval
            </Button>
          )}
          {status === 'Submitted' && (
            <Button
              disabled={busy}
              onClick={() => run(() => inventoryService.approveStockAdjustment(id))}
            >
              <CheckCircle /> Approve
            </Button>
          )}
          {status === 'Approved' && (
            <Button
              disabled={busy}
              onClick={() => run(() => inventoryService.postStockAdjustment(id))}
            >
              <Upload /> Post to Stock
            </Button>
          )}
          {(status === 'Submitted' || status === 'Approved') && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setRejecting(true)}
              className="text-red-700"
            >
              <XCircle /> Reject
            </Button>
          )}
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {rejecting && (
        <div className="rounded-lg border bg-white p-3">
          <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="reject-reason">
            Reason for rejection
          </label>
          <textarea
            id="reject-reason"
            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => run(() => inventoryService.rejectStockAdjustment(id, reason.trim() || undefined))}
            >
              Reject Adjustment
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        <div className="rounded-lg border bg-white p-3">
          <p className="text-sm text-gray-500">Write-on value</p>
          <p className="text-xl font-semibold text-green-700">{money(adjustment.positiveAdjustmentValue)}</p>
        </div>
        <div className="rounded-lg border bg-white p-3">
          <p className="text-sm text-gray-500">Write-off value</p>
          <p className="text-xl font-semibold text-red-700">{money(adjustment.negativeAdjustmentValue)}</p>
        </div>
        <div className="rounded-lg border bg-white p-3">
          <p className="text-sm text-gray-500">Net impact</p>
          <p className="text-xl font-semibold text-gray-900">{money(adjustment.totalAdjustmentValue)}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        <DataGrid>
          <thead className="text-gray-500">
            <tr>
              <th>Item</th>
              <th className="text-right">System Qty</th>
              <th className="text-right">Physical Qty</th>
              <th className="text-right">Adjustment</th>
              <th className="text-right">Rate</th>
              <th className="text-right">Value</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <div className="font-medium text-gray-900">{l.itemCode}</div>
                  <div className="text-xs text-gray-500">{l.itemName}</div>
                </td>
                <td className="text-right">{Number(l.systemQuantity)} {l.uom}</td>
                <td className="text-right">{Number(l.physicalQuantity)} {l.uom}</td>
                <td className={`px-3 py-2 text-right font-semibold ${Number(l.adjustmentQuantity) < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {Number(l.adjustmentQuantity) > 0 ? '+' : ''}
                  {Number(l.adjustmentQuantity)}
                </td>
                <td className="text-right">{money(l.valuationRate)}</td>
                <td className="text-right">{money(l.adjustmentValue)}</td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-gray-500">
                  No lines on this adjustment.
                </td>
              </tr>
            )}
          </tbody>
        </DataGrid>
      </div>

      {(adjustment.reason || adjustment.rejectionReason || adjustment.remarks) && (
        <div className="rounded-lg border bg-white p-3 text-sm text-gray-700 space-y-1">
          {adjustment.reason && <p><span className="font-medium">Reason:</span> {adjustment.reason}</p>}
          {adjustment.remarks && <p><span className="font-medium">Remarks:</span> {adjustment.remarks}</p>}
          {adjustment.rejectionReason && <p><span className="font-medium">Rejected:</span> {adjustment.rejectionReason}</p>}
        </div>
      )}
    </div>
  );
}
