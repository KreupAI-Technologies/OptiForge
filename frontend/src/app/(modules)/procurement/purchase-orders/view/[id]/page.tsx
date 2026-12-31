'use client';

import { PurchaseOrderDetails } from '@/components/procurement/PurchaseOrderDetails';
import { DataGrid } from '@/components/data-grid';
import { cn } from '@/lib/utils';
import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Link from 'next/link';
import { ArrowLeft, Printer, Mail, Truck, CheckCircle, XCircle, RotateCcw, AlertCircle, Send, ThumbsDown, MessageSquare } from 'lucide-react';
import { purchaseOrderService, PurchaseOrder } from '@/services/purchase-order.service';
import { apiErrorMessage } from '@/services/purchase-requisition.service';
import ReasonDialog from '@/components/procurement/ReasonDialog';
import RecordAttachments from '@/components/procurement/RecordAttachments';
import { currencySign } from '@/lib/currency';

export default function PurchaseOrderDetailPage() {
    const params = useParams();
    const router = useRouter();
    const orderId = params.id as string;

    const [order, setOrder] = useState<PurchaseOrder | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [showCancelModal, setShowCancelModal] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [dialog, setDialog] = useState<null | 'reject' | 'info' | 'send'>(null);

    const loadOrder = async () => {
        setLoadError(null);
        try {
            setLoading(true);
            const po = await purchaseOrderService.getPurchaseOrderById(orderId);
            setOrder(po);
        } catch (err) {
            setLoadError(apiErrorMessage(err, 'Failed to load purchase order'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (orderId) loadOrder();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orderId]);

    const runAction = async (
        name: string,
        fn: () => Promise<PurchaseOrder>,
        successText: string,
    ) => {
        setActionError(null);
        setSuccessMessage(null);
        try {
            setBusyAction(name);
            const updated = await fn();
            setOrder(updated);
            setSuccessMessage(successText);
        } catch (err) {
            setActionError(apiErrorMessage(err, `Failed to ${name} purchase order`));
        } finally {
            setBusyAction(null);
        }
    };

    const handleSubmitForApproval = () =>
        runAction('submit', () => purchaseOrderService.submitPurchaseOrder(orderId), 'Purchase order submitted for approval.');

    const handleApprove = () =>
        runAction('approve', () => purchaseOrderService.approvePurchaseOrder(orderId), 'Purchase order approved.');

    const handleClose = () => {
        if (!window.confirm('Close this purchase order? What was received is booked as spent and the rest of its budget commitment is released.')) return;
        return runAction('close', () => purchaseOrderService.closePurchaseOrder(orderId), 'Purchase order closed.');
    };

    const emailHref = () => {
        if (!order) return '#';
        const lines = (order.items ?? []).map((i) => `- ${i.itemName}: ${i.quantity} ${i.unit} @ ${i.unitPrice}`).join('\n');
        const body = `Dear ${order.vendorName},\n\nPlease find our purchase order ${order.poNumber} dated ${order.orderDate}.\n\n${lines}\n\nTotal: ${order.currency} ${(order.totalAmount ?? 0).toLocaleString()}\nDelivery by: ${order.deliveryDate}\n\nPlease confirm receipt.`;
        return `mailto:${order.sentTo && order.sentTo.includes('@') ? order.sentTo : ''}?subject=${encodeURIComponent(`Purchase Order ${order.poNumber}`)}&body=${encodeURIComponent(body)}`;
    };

    const handleCancel = () => {
        setActionError(null);
        setSuccessMessage(null);
        setCancelReason('');
        setShowCancelModal(true);
    };

    const confirmCancel = async () => {
        await runAction(
            'cancel',
            () => purchaseOrderService.cancelPurchaseOrder(orderId, cancelReason.trim() || undefined),
            'Purchase order cancelled.',
        );
        setShowCancelModal(false);
    };

    if (loading) {
        return (
            <div className="w-full p-3">
                <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                    Loading purchase order…
                </div>
            </div>
        );
    }

    if (loadError || !order) {
        return (
            <div className="w-full p-3">
                <Button variant="ghost" onClick={() => router.back()} className="mb-2">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    {loadError ?? 'Purchase order not found.'}
                </div>
            </div>
        );
    }

    const statusColor =
        order.status === 'Cancelled'
            ? 'bg-red-600'
            : order.status === 'Closed' || order.status === 'Fully Received'
                ? 'bg-gray-600'
                : order.status === 'Approved'
                    ? 'bg-green-600'
                    : order.status === 'Rejected'
                        ? 'bg-orange-600'
                        : 'bg-blue-600';
    const editable = order.status === 'Draft' || order.status === 'Rejected';
    const cancellable = ['Draft', 'Pending Approval', 'Rejected', 'Approved', 'Sent to Vendor'].includes(order.status) && order.receivedAmount <= 0;
    const closable = ['Approved', 'Sent to Vendor', 'Partially Received', 'Fully Received'].includes(order.status);
    const receivable = ['Approved', 'Sent to Vendor', 'Partially Received'].includes(order.status);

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
                        <h1 className="text-xl font-semibold">Purchase Order {order.poNumber}</h1>
                        <Badge className={statusColor}>{order.status}</Badge>
                    </div>
                    <p className="text-gray-600 mt-1">
                        Vendor: {order.vendorName} | Date: {(order.orderDate || '').split('T')[0]}
                    </p>
                </div>

                <div className="flex flex-wrap gap-2 justify-end">
                    {(order.status === 'Draft' || order.status === 'Rejected' || (order.status === 'Pending Approval' && order.infoRequested)) && (
                        <Button
                            onClick={handleSubmitForApproval}
                            disabled={busyAction !== null}
                            
                        >
                            {busyAction === 'submit' ? 'Submitting…' : order.status === 'Draft' ? 'Submit for Approval' : 'Resubmit'}
                        </Button>
                    )}
                    {order.status === 'Pending Approval' && !order.infoRequested && (
                        <>
                            <Button
                                onClick={handleApprove}
                                disabled={busyAction !== null}
                                
                            >
                                {busyAction === 'approve' ? 'Approving…' : 'Approve'}
                            </Button>
                            <Button variant="outline" onClick={() => setDialog('reject')} disabled={busyAction !== null}>
                                <ThumbsDown className="mr-2 h-4 w-4" />
                                Reject
                            </Button>
                            <Button variant="outline" onClick={() => setDialog('info')} disabled={busyAction !== null}>
                                <MessageSquare className="mr-2 h-4 w-4" />
                                Request Info
                            </Button>
                        </>
                    )}
                    {order.status === 'Approved' && (
                        <Button onClick={() => setDialog('send')} disabled={busyAction !== null} className="bg-blue-600 hover:bg-blue-700">
                            <Send className="mr-2 h-4 w-4" />
                            Send to Vendor
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => window.print()}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print
                    </Button>
                    <a
                        href={emailHref()}
                        className={buttonVariants({ variant: 'outline' })}
                    >
                        <Mail />
                        Email Vendor
                    </a>
                    {receivable && (
                        <Link
                            href="/procurement/grn/add"
                            className={buttonVariants({ variant: 'outline' })}
                        >
                            <Truck />
                            Receive Goods
                        </Link>
                    )}
                </div>
            </div>

            {actionError && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <XCircle className="h-4 w-4" />
                    {actionError}
                </div>
            )}
            {successMessage && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                    <CheckCircle className="h-4 w-4" />
                    {successMessage}
                </div>
            )}

            {order.infoRequested && order.infoRequestMessage && (
                <div className="mb-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
                    The approver asked: {order.infoRequestMessage}. Update the order if needed and resubmit it.
                </div>
            )}
            {order.status === 'Rejected' && order.rejectionReason && (
                <div className="mb-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">
                    Rejected: {order.rejectionReason}. Edit the order (it reopens as a draft) or resubmit it.
                </div>
            )}
            {order.status === 'Cancelled' && order.cancellationReason && (
                <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    Cancelled: {order.cancellationReason}
                </div>
            )}

            {/* Order Content */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                {/* Main Order Details */}
                <div className="lg:col-span-2">
                    <Tabs defaultValue="details">
                        <TabsList className="mb-2">
                            <TabsTrigger value="details">Order Details</TabsTrigger>
                        </TabsList>

                        <TabsContent value="details">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Order Details</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    {/* Vendor Info */}
                                    <div className="mb-2 pb-3 border-b">
                                        {order.prReference && (
                                            <p className="mb-2 text-sm text-gray-600">
                                                Raised from requisition{' '}
                                                {order.prId ? (
                                                    <Link href={`/procurement/requisitions/view/${order.prId}`} className="text-blue-600 hover:underline">
                                                        {order.prReference}
                                                    </Link>
                                                ) : (
                                                    order.prReference
                                                )}
                                                {order.department ? ` · ${order.department}` : ''}
                                            </p>
                                        )}
                                        <h3 className="font-semibold mb-2">Vendor Information:</h3>
                                        <p className="font-medium">{order.vendorName}</p>
                                        {order.vendorAddress && <p className="text-sm text-gray-600">{order.vendorAddress}</p>}
                                        {order.vendorContact && <p className="text-sm text-gray-600">Contact: {order.vendorContact}</p>}
                                    </div>

                                    {/* Line Items */}
                                    <DataGrid className="mb-3">
                                        <thead>
                                            <tr>
                                                <th>Description</th>
                                                <th className="text-center">Qty</th>
                                                <th className="text-right">Rate</th>
                                                <th className="text-right">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(order.items ?? []).map((item, idx) => (
                                                <tr key={item.id || idx}>
                                                    <td>{item.itemName || item.description}</td>
                                                    <td className="text-center">{item.quantity}</td>
                                                    <td className="text-right">{currencySign(order?.currency)}{(item.unitPrice ?? 0).toLocaleString()}</td>
                                                    <td className="text-right font-semibold">{currencySign(order?.currency)}{(item.totalAmount ?? 0).toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </DataGrid>

                                    {/* Totals */}
                                    <div className="flex justify-end">
                                        <div className="w-64">
                                            <div className="flex justify-between py-2">
                                                <span className="text-gray-600">Subtotal:</span>
                                                <span className="font-semibold">{currencySign(order.currency)}{(order.subtotal ?? 0).toLocaleString()}</span>
                                            </div>
                                            {order.discountAmount > 0 && (
                                                <div className="flex justify-between py-2">
                                                    <span className="text-gray-600">Discount{order.discountPercentage ? ` (${order.discountPercentage}%)` : ''}:</span>
                                                    <span className="font-semibold">-{currencySign(order.currency)}{order.discountAmount.toLocaleString()}</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between py-2">
                                                <span className="text-gray-600">Tax:</span>
                                                <span className="font-semibold">{currencySign(order.currency)}{(order.taxAmount ?? 0).toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between py-2 border-t-2 border-gray-300">
                                                <span className="text-base font-semibold">Total:</span>
                                                <span className="text-base font-semibold text-blue-600">{currencySign(order.currency)}{(order.totalAmount ?? 0).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <PurchaseOrderDetails order={order} />
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>

                {/* Sidebar */}
                <div className="space-y-2">
                    {/* Status Cards */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Delivery</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center gap-2 mb-2">
                                <Truck className="h-4 w-4 text-orange-600" />
                                <span className="font-semibold text-orange-600">{order.status}</span>
                            </div>
                            <div className="text-sm text-gray-600">
                                Expected: <span className="font-medium text-gray-900">{(order.deliveryDate || '').split('T')[0]}</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Payment Terms</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center gap-2 mb-2">
                                <CheckCircle className="h-4 w-4 text-gray-400" />
                                <span className="font-semibold text-gray-600">{order.paymentTerms}</span>
                            </div>
                            {['Partially Received', 'Fully Received', 'Sent to Vendor', 'Closed'].includes(order.status) && (
                                <Link
                                    href="/procurement/invoices"
                                    className={cn(buttonVariants({ variant: 'outline' }), 'block w-full')}
                                >
                                    Record Bill
                                </Link>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Budget</CardTitle>
                        </CardHeader>
                        <CardContent className="text-sm text-gray-700 space-y-1">
                            {order.budgetCommitment ? (
                                <p>
                                    {currencySign(order.currency)}{(order.budgetCommitment.amount ?? 0).toLocaleString()} committed against{' '}
                                    <Link href="/procurement/budget" className="text-blue-600 hover:underline">
                                        {order.budgetCommitment.budgetName}
                                    </Link>
                                    .
                                </p>
                            ) : order.status === 'Draft' || order.status === 'Pending Approval' || order.status === 'Rejected' ? (
                                <p>Checked against the {order.department || 'department'} budget when approved.</p>
                            ) : (
                                <p>No budget commitment{order.department ? ` (${order.department} has no budget set)` : ''}.</p>
                            )}
                            {order.sentToVendorAt && (
                                <p>Sent to {order.sentTo || order.vendorName} on {order.sentToVendorAt.slice(0, 10)}.</p>
                            )}
                            {order.approvedByName && <p>Approved by {order.approvedByName}.</p>}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Attachments</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <RecordAttachments entityType="purchase-order" entityId={orderId} readOnly={!editable} hint="Quotes, drawings, vendor confirmation" />
                        </CardContent>
                    </Card>

                    {/* Quick Actions */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Quick Actions</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {receivable && (
                                <Link
                                    href="/procurement/grn/add"
                                    className={cn(buttonVariants({ variant: 'outline' }), 'block w-full')}
                                >
                                    Create GRN
                                </Link>
                            )}
                            {closable && (
                                <Button
                                    className="w-full"
                                    variant="outline"
                                    onClick={handleClose}
                                    disabled={busyAction !== null}
                                >
                                    <RotateCcw className="mr-2 h-4 w-4" />
                                    {busyAction === 'close' ? 'Closing…' : 'Close Order'}
                                </Button>
                            )}
                            {cancellable && (
                                <Button
                                    className="w-full text-red-600"
                                    variant="outline"
                                    onClick={handleCancel}
                                    disabled={busyAction !== null}
                                >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    {busyAction === 'cancel' ? 'Cancelling…' : 'Cancel Order'}
                                </Button>
                            )}
                            {editable && (
                                <Button
                                    className="w-full"
                                    variant="outline"
                                    onClick={() => router.push(`/procurement/orders/edit/${orderId}`)}
                                >
                                    Edit
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Cancel Purchase Order Modal */}
            {showCancelModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
                    <div className="bg-white rounded-lg w-full max-w-md">
                        <div className="px-3 py-3 border-b">
                            <h2 className="text-base font-semibold">Cancel Purchase Order</h2>
                        </div>
                        <div className="px-3 py-3">
                            <label htmlFor="cancel-reason" className="block text-sm font-medium text-gray-700 mb-1">
                                Reason (optional)
                            </label>
                            <textarea
                                id="cancel-reason"
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                rows={4}
                                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                                placeholder="Reason for cancelling this purchase order…"
                            />
                        </div>
                        <div className="px-3 py-3 border-t flex justify-end gap-2">
                            <Button
                                variant="outline"
                                onClick={() => setShowCancelModal(false)}
                                disabled={busyAction === 'cancel'}
                            >
                                Keep Order
                            </Button>
                            <Button
                                onClick={confirmCancel}
                                disabled={busyAction === 'cancel'}
                                
                            >
                                {busyAction === 'cancel' && (
                                    <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                                )}
                                {busyAction === 'cancel' ? 'Cancelling…' : 'Confirm Cancellation'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
            {dialog === 'reject' && (
                <ReasonDialog
                    title={`Reject ${order.poNumber}`}
                    label="Reason"
                    confirmLabel="Reject"
                    required
                    onClose={() => setDialog(null)}
                    onConfirm={async (reason) => {
                        setOrder(await purchaseOrderService.rejectPurchaseOrder(orderId, reason));
                        setDialog(null);
                        setSuccessMessage('Purchase order rejected.');
                    }}
                />
            )}
            {dialog === 'info' && (
                <ReasonDialog
                    title="Request more information"
                    label="What do you need to know?"
                    confirmLabel="Send back"
                    tone="primary"
                    required
                    onClose={() => setDialog(null)}
                    onConfirm={async (message) => {
                        setOrder(await purchaseOrderService.requestInfo(orderId, message));
                        setDialog(null);
                        setSuccessMessage('Sent back to the buyer for information.');
                    }}
                />
            )}
            {dialog === 'send' && (
                <ReasonDialog
                    title={`Send ${order.poNumber} to ${order.vendorName}`}
                    label="Sent to (email or contact; blank = vendor)"
                    confirmLabel="Mark as sent"
                    tone="primary"
                    onClose={() => setDialog(null)}
                    onConfirm={async (sentTo) => {
                        setOrder(await purchaseOrderService.sendToVendor(orderId, sentTo || undefined));
                        setDialog(null);
                        setSuccessMessage('Purchase order marked as sent to the vendor. Use Email Vendor to mail it.');
                    }}
                />
            )}
        </div>
    );
}
