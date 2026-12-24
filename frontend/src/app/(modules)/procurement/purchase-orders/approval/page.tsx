'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { POApprovalWorkflowUI, PurchaseOrderApproval } from '@/components/procurement/POApprovalWorkflowUI';
import { purchaseOrderService, PurchaseOrder } from '@/services/purchase-order.service';
import { apiErrorMessage } from '@/services/purchase-requisition.service';
import { companyCurrency, currencySign } from '@/lib/currency';

const APPROVER_ID = 'current-approver';

/** One PO awaiting approval, in the shape the approval chain view draws. */
function toApproval(po: PurchaseOrder): PurchaseOrderApproval {
  const requester = {
    id: po.createdBy || 'buyer',
    name: po.buyerName || po.createdBy || 'Buyer',
    role: 'Buyer',
    email: '',
    department: po.department || 'Procurement',
  };
  const history: PurchaseOrderApproval['history'] = [
    { action: 'Created', user: requester.name, date: po.createdAt, details: po.prReference ? `From requisition ${po.prReference}` : 'Purchase order raised' },
    { action: 'Submitted', user: requester.name, date: po.updatedAt, details: 'Submitted for approval' },
  ];
  if (po.infoRequested) {
    history.push({ action: 'Information requested', user: 'Approver', date: po.updatedAt, details: po.infoRequestMessage });
  }
  return {
    id: po.id,
    poNumber: po.poNumber,
    title: `${po.vendorName} — ${(po.items ?? []).length} line(s)`,
    description: po.notes || `Delivery by ${po.deliveryDate}${po.department ? `, ${po.department}` : ''}.`,
    vendor: { name: po.vendorName, id: po.vendorId },
    amount: po.totalAmount,
    currency: po.currency || companyCurrency(),
    requestedBy: requester,
    requestDate: po.createdAt,
    urgency: 'medium',
    category: po.department || 'Purchase order',
    currentStepIndex: 1,
    attachments: [],
    steps: [
      {
        id: 'raised',
        name: 'Raised by buyer',
        description: 'Purchase order prepared and submitted',
        status: 'approved',
        approver: requester,
        approvalDate: po.updatedAt,
      },
      {
        id: 'approval',
        name: 'Procurement approval',
        description: po.department
          ? `Approval commits the order to the ${po.department} budget (refused if the budget cannot cover it)`
          : 'Approval by a procurement approver other than the buyer',
        status: 'current',
        approver: { id: APPROVER_ID, name: 'You', role: 'Approver', email: '', department: 'Procurement' },
      },
    ],
    history,
  };
}

export default function POApprovalWorkflowPage() {
  const router = useRouter();
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState<PurchaseOrder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await purchaseOrderService.getAllPurchaseOrders({ status: 'Pending Approval' });
      // The list read has no lines; fetch each pending order in full.
      const full = await Promise.all(data.map((po) => purchaseOrderService.getPurchaseOrderById(po.id)));
      setPending(full);
      setSelectedId((cur) => (cur && full.some((p) => p.id === cur) ? cur : full[0]?.id ?? null));
    } catch (err) {
      setActionError(apiErrorMessage(err, 'Failed to load purchase orders awaiting approval.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setActionError(null);
    setActionMessage(null);
    try {
      await fn();
      setActionMessage(done);
      await load();
    } catch (err) {
      setActionError(apiErrorMessage(err, 'Action failed.'));
    }
  };

  const selected = pending.find((p) => p.id === selectedId);

  return (
    <div className="min-h-screen dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-6 w-px bg-gray-300 dark:bg-gray-600" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-white">PO Approval Workflow</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">Purchase orders waiting for your approval</p>
          </div>
        </div>
      </div>

      <div className="p-3">
        {actionError && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
        )}
        {actionMessage && (
          <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{actionMessage}</div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : pending.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-center text-gray-600">
            No purchase orders are waiting for approval.{' '}
            <Link href="/procurement/purchase-orders" className="text-blue-600 hover:underline">
              All purchase orders
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-4">
            <div className="space-y-2 lg:col-span-1">
              {pending.map((po) => (
                <button
                  key={po.id}
                  onClick={() => setSelectedId(po.id)}
                  className={`w-full rounded-lg border p-3 text-left ${po.id === selectedId ? 'border-blue-500 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50'}`}
                >
                  <div className="font-medium text-gray-900">{po.poNumber}</div>
                  <div className="text-sm text-gray-600">{po.vendorName}</div>
                  <div className="text-sm font-semibold text-gray-900">{currencySign(po.currency)}{(po.totalAmount ?? 0).toLocaleString('en-IN')}</div>
                  {po.infoRequested && <div className="text-xs text-yellow-700">Information requested</div>}
                </button>
              ))}
            </div>
            <div className="lg:col-span-3">
              {selected && (
                <POApprovalWorkflowUI
                  key={selected.id}
                  purchaseOrder={toApproval(selected)}
                  currentUserId={APPROVER_ID}
                  onApprove={(poId, _stepId, comments) =>
                    act(() => purchaseOrderService.approvePurchaseOrder(poId, comments || undefined), 'Purchase order approved and committed to budget.')
                  }
                  onReject={(poId, _stepId, reason) =>
                    act(() => purchaseOrderService.rejectPurchaseOrder(poId, reason), 'Purchase order rejected.')
                  }
                  onDelegate={(poId, _stepId, delegateToId) => {
                    if (!delegateToId) {
                      setActionError('A delegate must be specified.');
                      return;
                    }
                    act(() => purchaseOrderService.delegateApproval(poId, delegateToId), `Approval delegated to ${delegateToId}.`);
                  }}
                  onRequestInfo={(poId, message) => {
                    if (!message) {
                      setActionError('An information-request message is required.');
                      return;
                    }
                    act(() => purchaseOrderService.requestInfo(poId, message), 'Sent back to the buyer for information.');
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
