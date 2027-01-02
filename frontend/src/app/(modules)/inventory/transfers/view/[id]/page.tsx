'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { inventoryService } from '@/services/InventoryService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Printer, Truck, CheckCircle, ArrowRight, Send, XCircle, PackageCheck } from 'lucide-react';
import { printCurrentView } from '@/lib/export';

const errorText = (err: unknown, fallback: string) =>
    (err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : fallback);

const CARRIAGE = [
    ['transporterName', 'Transporter'],
    ['vehicleNumber', 'Vehicle number'],
    ['driverName', 'Driver'],
    ['lrNumber', 'LR / tracking number'],
] as const;

export default function StockTransferDetailPage() {
    const params = useParams();
    const router = useRouter();
    const id = params.id as string;

    const [transfer, setTransfer] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Per-line received / damaged quantities, entered while receiving.
    const [receipt, setReceipt] = useState<Record<string, { received: string; damaged: string }>>({});

    const [carriage, setCarriage] = useState({ transporterName: '', vehicleNumber: '', driverName: '', lrNumber: '' });

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const data = await inventoryService.getStockTransfer(id);
            setTransfer(data);
            setReceipt(
                Object.fromEntries(
                    (data?.lines ?? []).map((l: any) => [
                        l.id,
                        { received: String(Number(l.dispatchedQuantity) || 0), damaged: '0' },
                    ]),
                ),
            );
        } catch (err) {
            setError(errorText(err, 'Failed to load stock transfer'));
            setTransfer(null);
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
            await load();
        } catch (err) {
            setError(errorText(err, 'The action failed'));
        } finally {
            setBusy(false);
        }
    };

    if (loading || !transfer) {
        return (
            <div className="w-full p-3">
                <Button variant="ghost" onClick={() => router.back()} className="mb-2">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <Card>
                    <CardContent className="py-12 text-center text-gray-500">
                        {loading ? 'Loading transfer...' : error ?? 'Transfer not found.'}
                    </CardContent>
                </Card>
            </div>
        );
    }

    const lines: any[] = transfer?.lines ?? [];
    const status: string = transfer?.status ?? '';
    const receiving = status === 'In Transit';

    const handleReceive = () =>
        run(() =>
            inventoryService.receiveStockTransfer(id, {
                lines: lines.map((l) => ({
                    lineId: l.id,
                    receivedQuantity: Number(receipt[l.id]?.received ?? 0),
                    damageQuantity: Number(receipt[l.id]?.damaged ?? 0),
                })),
            }),
        );

    return (
        <div className="p-3">
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
                <div>
                    <Button variant="ghost" onClick={() => router.back()} className="mb-2">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back
                    </Button>
                    <div className="flex items-center gap-3">
                        <h1 className="text-xl font-semibold">Transfer {transfer?.transferNumber ?? id}</h1>
                        <Badge className="bg-green-600">{status || 'Unknown'}</Badge>
                    </div>
                    <p className="text-gray-600 mt-1">
                        Date: {String(transfer?.transferDate ?? '-').split('T')[0]} | Ref: {transfer?.transferNumber ?? id}
                    </p>
                </div>

                <div className="flex gap-2">
                    <Button variant="outline" onClick={printCurrentView}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print Slip
                    </Button>
                    {(status === 'Draft' || status === 'Rejected') && (
                        <Button disabled={busy} onClick={() => run(() => inventoryService.submitStockTransfer(id))}>
                            <Send className="mr-2 h-4 w-4" />
                            Submit
                        </Button>
                    )}
                    {status === 'Submitted' && (
                        <Button disabled={busy} onClick={() => run(() => inventoryService.approveStockTransfer(id))}>
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Approve
                        </Button>
                    )}
                    {status === 'Submitted' && (
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                const reason = window.prompt('Why is the transfer rejected?')?.trim();
                                if (reason) run(() => inventoryService.rejectStockTransfer(id, reason));
                            }}
                        >
                            <XCircle className="mr-2 h-4 w-4" />
                            Reject
                        </Button>
                    )}
                    {status === 'Approved' && (
                        <Button disabled={busy} onClick={() => run(() => inventoryService.dispatchStockTransfer(id, carriage))}>
                            <Truck className="mr-2 h-4 w-4" />
                            Dispatch
                        </Button>
                    )}
                    {receiving && (
                        <Button disabled={busy} onClick={handleReceive}>
                            <PackageCheck className="mr-2 h-4 w-4" />
                            Verify Receipt
                        </Button>
                    )}
                    {['Draft', 'Submitted', 'Approved'].includes(status) && (
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => run(() => inventoryService.cancelStockTransfer(id))}
                        >
                            <XCircle className="mr-2 h-4 w-4" />
                            Cancel Transfer
                        </Button>
                    )}
                </div>
            </div>

            {error && (
                <div className="mb-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                <div className="lg:col-span-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>Transfer Details</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg mb-2">
                                <div>
                                    <p className="text-sm text-gray-500">From Location</p>
                                    <p className="font-semibold text-base">{transfer?.fromWarehouseName ?? transfer?.fromWarehouseId ?? '-'}</p>
                                </div>
                                <ArrowRight className="text-gray-400 w-4 h-4" />
                                <div className="text-right">
                                    <p className="text-sm text-gray-500">To Location</p>
                                    <p className="font-semibold text-base">{transfer?.toWarehouseName ?? transfer?.toWarehouseId ?? '-'}</p>
                                </div>
                            </div>

                            <table className="of-table mb-3">
                                <thead>
                                    <tr>
                                        <th>Item Code</th>
                                        <th>Description</th>
                                        <th className="text-right">Requested</th>
                                        <th className="text-right">Dispatched</th>
                                        <th className="text-right">Received</th>
                                        {receiving && <th className="text-right">Damaged</th>}
                                        {!receiving && <th className="text-right">Short / Damaged</th>}
                                        <th className="pl-2">UOM</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {lines.map((item: any) => (
                                        <tr key={item.id}>
                                            <td className="font-medium text-blue-600">{item?.itemCode ?? '-'}</td>
                                            <td>{item?.itemName ?? '-'}</td>
                                            <td className="text-right font-semibold">{Number(item?.requestedQuantity ?? 0)}</td>
                                            <td className="text-right">{Number(item?.dispatchedQuantity ?? 0)}</td>
                                            {receiving ? (
                                                <>
                                                    <td className="text-right">
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            aria-label={`Received quantity of ${item?.itemCode}`}
                                                            className="h-8 w-24 text-right rounded border border-gray-300 px-2 text-sm"
                                                            value={receipt[item.id]?.received ?? ''}
                                                            onChange={(e) =>
                                                                setReceipt((r) => ({ ...r, [item.id]: { ...r[item.id], received: e.target.value } }))
                                                            }
                                                        />
                                                    </td>
                                                    <td className="text-right">
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            aria-label={`Damaged quantity of ${item?.itemCode}`}
                                                            className="h-8 w-24 text-right rounded border border-gray-300 px-2 text-sm"
                                                            value={receipt[item.id]?.damaged ?? ''}
                                                            onChange={(e) =>
                                                                setReceipt((r) => ({ ...r, [item.id]: { ...r[item.id], damaged: e.target.value } }))
                                                            }
                                                        />
                                                    </td>
                                                </>
                                            ) : (
                                                <>
                                                    <td className="text-right">{Number(item?.receivedQuantity ?? 0)}</td>
                                                    <td className="text-right">
                                                        {Number(item?.shortageQuantity ?? 0)} / {Number(item?.damageQuantity ?? 0)}
                                                    </td>
                                                </>
                                            )}
                                            <td className="text-gray-600 pl-2">{item?.uom ?? '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {status === 'Approved' ? (
                                <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                                    {CARRIAGE.map(([key, label]) => (
                                        <label key={key} className="text-sm text-gray-700">
                                            <span className="mb-1 block">{label}</span>
                                            <input
                                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                                value={carriage[key]}
                                                onChange={(e) => setCarriage((c) => ({ ...c, [key]: e.target.value }))}
                                            />
                                        </label>
                                    ))}
                                </div>
                            ) : (
                                CARRIAGE.some(([key]) => transfer?.[key]) && (
                                    <p className="mb-2 text-sm text-gray-600">
                                        {CARRIAGE.filter(([key]) => transfer?.[key]).map(([key, label]) => `${label}: ${transfer[key]}`).join(' | ')}
                                    </p>
                                )
                            )}

                            <div className="border-t pt-3">
                                {transfer?.rejectionReason && (
                                    <p className="text-sm text-red-700"><span className="font-medium">Rejected:</span> {transfer.rejectionReason}</p>
                                )}
                                <p className="text-sm text-gray-600"><span className="font-medium">Notes:</span> {transfer?.remarks ?? '-'}</p>
                                {receiving && (
                                    <p className="mt-1 text-xs text-gray-500">
                                        Quantity neither received nor damaged is recorded as a shortage and written off from stock in transit.
                                    </p>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>Workflow</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-2">
                                {[
                                    { label: 'Requested', by: transfer?.requestedByName ?? transfer?.createdBy, done: true },
                                    { label: 'Approved', by: transfer?.approvedByName ?? transfer?.approvedBy, done: !!transfer?.approvedAt },
                                    { label: 'Dispatched (in transit)', by: transfer?.dispatchedByName, done: !!transfer?.dispatchedAt },
                                    { label: 'Received', by: transfer?.receivedByName, done: !!transfer?.receivedAt },
                                ].map((step, i) => (
                                    <div key={step.label}>
                                        {i > 0 && <div className="w-0.5 h-4 bg-gray-200 ml-4 mb-2"></div>}
                                        <div className="flex items-center gap-3">
                                            <div
                                                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                                    step.done ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-700'
                                                }`}
                                            >
                                                {i === 2 ? <Truck className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium">{step.label}</p>
                                                <p className="text-xs text-gray-500">{step.done ? `by ${step.by ?? '-'}` : 'Pending'}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
