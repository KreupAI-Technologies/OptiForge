'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle, Printer, Send, Upload, XCircle } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';
import { printCurrentView } from '@/lib/export';

const errorText = (err: unknown, fallback: string) =>
  (err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : fallback);

const money = (n: unknown) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
        <div className="rounded-lg border bg-white py-12 text-center text-gray-500">
          {loading ? 'Loading adjustment...' : error ?? 'Adjustment not found.'}
        </div>
      </div>
    );
  }

  const status: string = adjustment.status;
  const lines: any[] = adjustment.lines ?? [];

  return (
    <div className="w-full p-3 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <button onClick={() => router.back()} className="mb-2 flex items-center gap-2 text-gray-600">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <h1 className="text-2xl font-bold text-gray-900">
            Adjustment {adjustment.adjustmentNumber}{' '}
            <span className="ml-2 rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">{status}</span>
          </h1>
          <p className="mt-1 text-gray-600">
            {adjustment.adjustmentType} · {adjustment.warehouseName || adjustment.warehouseId} ·{' '}
            {String(adjustment.adjustmentDate ?? '').split('T')[0]}
            {adjustment.referenceNumber ? ` · ${adjustment.referenceType} ${adjustment.referenceNumber}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={printCurrentView} className="flex items-center gap-2 rounded-lg border px-4 py-2 hover:bg-gray-50">
            <Printer className="h-4 w-4" /> Print
          </button>
          {(status === 'Draft' || status === 'Rejected') && (
            <button
              disabled={busy}
              onClick={() => run(() => inventoryService.submitStockAdjustment(id))}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" /> Submit for Approval
            </button>
          )}
          {status === 'Submitted' && (
            <button
              disabled={busy}
              onClick={() => run(() => inventoryService.approveStockAdjustment(id))}
              className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
            >
              <CheckCircle className="h-4 w-4" /> Approve
            </button>
          )}
          {status === 'Approved' && (
            <button
              disabled={busy}
              onClick={() => run(() => inventoryService.postStockAdjustment(id))}
              className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" /> Post to Stock
            </button>
          )}
          {(status === 'Submitted' || status === 'Approved') && (
            <button
              disabled={busy}
              onClick={() => setRejecting(true)}
              className="flex items-center gap-2 rounded-lg border border-red-300 px-4 py-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" /> Reject
            </button>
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
            className="w-full rounded-lg border px-3 py-2"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-2 flex justify-end gap-2">
            <button onClick={() => setRejecting(false)} className="rounded-lg border px-4 py-2">
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={() => run(() => inventoryService.rejectStockAdjustment(id, reason.trim() || undefined))}
              className="rounded-lg bg-red-600 px-4 py-2 text-white disabled:opacity-50"
            >
              Reject Adjustment
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border bg-white p-3">
          <p className="text-sm text-gray-500">Write-on value</p>
          <p className="text-xl font-bold text-green-700">{money(adjustment.positiveAdjustmentValue)}</p>
        </div>
        <div className="rounded-lg border bg-white p-3">
          <p className="text-sm text-gray-500">Write-off value</p>
          <p className="text-xl font-bold text-red-700">{money(adjustment.negativeAdjustmentValue)}</p>
        </div>
        <div className="rounded-lg border bg-white p-3">
          <p className="text-sm text-gray-500">Net impact</p>
          <p className="text-xl font-bold text-gray-900">{money(adjustment.totalAdjustmentValue)}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left">Item</th>
              <th className="px-3 py-2 text-right">System Qty</th>
              <th className="px-3 py-2 text-right">Physical Qty</th>
              <th className="px-3 py-2 text-right">Adjustment</th>
              <th className="px-3 py-2 text-right">Rate</th>
              <th className="px-3 py-2 text-right">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900">{l.itemCode}</div>
                  <div className="text-xs text-gray-500">{l.itemName}</div>
                </td>
                <td className="px-3 py-2 text-right">{Number(l.systemQuantity)} {l.uom}</td>
                <td className="px-3 py-2 text-right">{Number(l.physicalQuantity)} {l.uom}</td>
                <td className={`px-3 py-2 text-right font-semibold ${Number(l.adjustmentQuantity) < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {Number(l.adjustmentQuantity) > 0 ? '+' : ''}
                  {Number(l.adjustmentQuantity)}
                </td>
                <td className="px-3 py-2 text-right">{money(l.valuationRate)}</td>
                <td className="px-3 py-2 text-right">{money(l.adjustmentValue)}</td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                  No lines on this adjustment.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
