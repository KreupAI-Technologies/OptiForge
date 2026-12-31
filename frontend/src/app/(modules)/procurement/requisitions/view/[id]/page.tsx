'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { purchaseRequisitionService, apiErrorMessage, type RequisitionDetails } from '@/services/purchase-requisition.service';
import ConvertRequisitionToPoModal from '@/components/procurement/ConvertRequisitionToPoModal';
import ReasonDialog from '@/components/procurement/ReasonDialog';
import RecordAttachments from '@/components/procurement/RecordAttachments';
import {
  ArrowLeft,
  Edit,
  FileText,
  CheckCircle,
  Clock,
  Package,
  Calendar,
  Banknote,
  Send,
  Ban,
  FileCheck,
  TrendingUp,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  FileSignature,
  ShoppingBag,
  ClipboardList,
} from 'lucide-react';
import { companyCurrency } from '@/lib/currency';

// TypeScript Interfaces
interface RequisitionItem {
  id: string;
  itemCode: string;
  description: string;
  specifications: string;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number;
  estimatedTotal: number;
  preferredVendor: string;
  category: string;
}

interface ApprovalHistoryItem {
  id: string;
  level: 'L1' | 'L2' | 'L3';
  approver: string;
  approverTitle: string;
  action: 'submitted' | 'approved' | 'rejected' | 'pending';
  comments: string;
  date: string;
  timestamp: string;
}

interface Requisition {
  id: string;
  prNumber: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'converted_to_po' | 'cancelled';
  requestedBy: string;
  requesterEmail: string;
  details: RequisitionDetails;
  requesterDepartment: string;
  requestDate: string;
  requiredByDate: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  purpose: string;
  justification: string;
  totalItems: number;
  totalValue: number;
  daysPending: number;
  budgetCode: string;
  costCenter: string;
  approverName: string;
  approverTitle: string;
  approvalDate: string;
  items: RequisitionItem[];
  approvalHistory: ApprovalHistoryItem[];
  linkedRFQ: string;
  linkedPO: string;
  linkedPOId?: string;
  infoRequestMessage?: string;
  rejectionReason?: string;
  notes: string;
  attachments: string[];
  createdAt: string;
  updatedAt: string;
}

// Empty requisition shell; hydrated from the backend on mount. Enum fields use
// valid defaults so config lookups never crash before data loads.
const emptyRequisition: Requisition = {
  id: '',
  prNumber: '',
  status: 'draft',
  requestedBy: '',
  requesterEmail: '',
  details: {},
  requesterDepartment: '',
  requestDate: '',
  requiredByDate: '',
  priority: 'medium',
  purpose: '',
  justification: '',
  totalItems: 0,
  totalValue: 0,
  daysPending: 0,
  budgetCode: '',
  costCenter: '',
  approverName: '',
  approverTitle: '',
  approvalDate: '',
  linkedRFQ: '',
  linkedPO: '',
  notes: '',
  attachments: [],
  createdAt: '',
  updatedAt: '',
  items: [],
  approvalHistory: [],
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700 border-gray-300',
  pending_approval: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  approved: 'bg-green-100 text-green-700 border-green-300',
  rejected: 'bg-red-100 text-red-700 border-red-300',
  converted_to_po: 'bg-blue-100 text-blue-700 border-blue-300',
  cancelled: 'bg-gray-100 text-gray-700 border-gray-300',
};

const priorityColors = {
  low: 'bg-green-100 text-green-700 border-green-300',
  medium: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  high: 'bg-orange-100 text-orange-700 border-orange-300',
  urgent: 'bg-red-100 text-red-700 border-red-300',
};

const categoryColors: Record<string, string> = {
  raw_materials: 'bg-blue-100 text-blue-700',
  spare_parts: 'bg-purple-100 text-purple-700',
  consumables: 'bg-green-100 text-green-700',
  capital_goods: 'bg-orange-100 text-orange-700',
  services: 'bg-pink-100 text-pink-700',
};

const actionColors = {
  submitted: 'bg-blue-100 text-blue-700 border-blue-300',
  approved: 'bg-green-100 text-green-700 border-green-300',
  rejected: 'bg-red-100 text-red-700 border-red-300',
  pending: 'bg-yellow-100 text-yellow-700 border-yellow-300',
};

/** The approval trail the backend records on the requisition itself. */
function buildHistory(raw: any): ApprovalHistoryItem[] {
  const out: ApprovalHistoryItem[] = [];
  const at = (v?: string) => (v ? String(v) : '');
  out.push({
    id: 'raised', level: 'L1', approver: raw.requestedByName ?? '', approverTitle: 'Requester',
    action: 'submitted', comments: raw.title ?? '', date: at(raw.requestDate), timestamp: at(raw.createdAt),
  });
  if (raw.approvedAt) {
    out.push({
      id: 'approved', level: 'L1', approver: raw.approvedByName ?? raw.approvedBy ?? '', approverTitle: 'Approver',
      action: 'approved', comments: raw.approvalNotes ?? '', date: at(raw.approvedAt).slice(0, 10), timestamp: at(raw.approvedAt),
    });
  } else if (raw.rejectedAt) {
    out.push({
      id: 'rejected', level: 'L1', approver: raw.rejectedByName ?? '', approverTitle: 'Approver',
      action: 'rejected', comments: raw.rejectionReason ?? '', date: at(raw.rejectedAt).slice(0, 10), timestamp: at(raw.rejectedAt),
    });
  } else if (raw.status === 'Pending Approval') {
    out.push({
      id: 'pending', level: 'L1', approver: '', approverTitle: 'Approver',
      action: 'pending', comments: raw.infoRequested ? `Information requested: ${raw.infoRequestMessage ?? ''}` : '',
      date: '', timestamp: '',
    });
  }
  return out;
}

export default function ViewRequisitionPage() {
  const router = useRouter();
  const params = useParams();
  const requisitionId = params.id as string;

  const [requisition, setRequisition] = useState<Requisition>(emptyRequisition);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const prStatusMap: Record<string, Requisition['status']> = {
      Draft: 'draft', 'Pending Approval': 'pending_approval', Approved: 'approved',
      Rejected: 'rejected', 'Converted to PO': 'converted_to_po', Cancelled: 'cancelled',
    };
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      setNotFound(false);
      try {
        const raw = (await purchaseRequisitionService.getRequisitionById(requisitionId)) as any;
        if (cancelled) return;
        if (!raw || (raw.id == null && raw.prNumber == null)) {
          setNotFound(true);
          return;
        }
        {
          const mappedItems: RequisitionItem[] | undefined = Array.isArray(raw.items) && (raw.items ?? []).length
            ? (raw.items ?? []).map((it: any, idx: number) => ({
                id: it.id ?? String(idx),
                itemCode: it.itemCode ?? '',
                description: it.itemName ?? it.description ?? '',
                specifications: it.specification || it.notes || it.description || '',
                quantity: Number(it.quantity ?? 0),
                unit: it.unit ?? '',
                estimatedUnitPrice: Number(it.estimatedUnitPrice ?? 0),
                estimatedTotal: Number(it.estimatedTotalPrice ?? 0),
                preferredVendor: it.suggestedVendorName ?? '',
                category: it.category ?? '',
              }))
            : undefined;
          setRequisition((prev) => ({
            ...prev,
            id: raw.id ?? prev.id,
            prNumber: raw.prNumber ?? prev.prNumber,
            status: prStatusMap[raw.status] ?? prev.status,
            requestedBy: raw.requestedByName ?? raw.requestedBy ?? prev.requestedBy,
            requesterDepartment: raw.department ?? prev.requesterDepartment,
            requestDate: raw.requestDate ?? prev.requestDate,
            requiredByDate: raw.requiredDate ?? prev.requiredByDate,
            priority: (String(raw.priority ?? '').toLowerCase() as Requisition['priority']) || prev.priority,
            purpose: raw.title ?? prev.purpose,
            justification: raw.justification ?? prev.justification,
            totalValue: raw.estimatedTotal != null ? Number(raw.estimatedTotal) : prev.totalValue,
            budgetCode: raw.budgetCode ?? prev.budgetCode,
            costCenter: raw.costCenter ?? prev.costCenter,
            requesterEmail: raw.details?.requesterEmail ?? '',
            details: raw.details ?? {},
            approverName: raw.approvedByName ?? prev.approverName,
            approvalDate: raw.approvedAt ?? prev.approvalDate,
            linkedPO: raw.convertedToPONumber ?? prev.linkedPO,
            linkedPOId: raw.convertedToPOId ?? '',
            infoRequestMessage: raw.infoRequested ? raw.infoRequestMessage ?? '' : '',
            rejectionReason: raw.rejectionReason ?? '',
            approvalHistory: buildHistory(raw),
            notes: raw.description ?? prev.notes,
            items: mappedItems ?? prev.items,
            totalItems: mappedItems ? mappedItems.length : prev.totalItems,
          }));
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load requisition');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [requisitionId, reloadKey]);

  const d = requisition.details;
  const deliveryRows = (
    [
      ['Requester phone', d.requesterPhone],
      ['Budget available', d.budgetAvailable ? `${companyCurrency()} ${Number(d.budgetAvailable).toLocaleString('en-IN')}` : ''],
      ['Deliver to', d.deliveryLocation],
      ['Delivery address', d.deliveryAddress],
      ['Contact person', d.contactPerson],
      ['Contact phone', d.contactPhone],
      ['Delivery instructions', d.deliveryInstructions],
      ['Alternatives considered', d.alternativeOptions],
    ] as [string, string | undefined][]
  ).filter(([, value]) => value);

  const [activeTab, setActiveTab] = useState<'overview' | 'items' | 'approvals'>('overview');
  const [approvalComment, setApprovalComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'reject' | 'cancel' | 'info' | 'convert'>(null);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(apiErrorMessage(err, 'Action failed'));
    } finally {
      setBusy(false);
    }
  };
  const submitPr = () => run(() => purchaseRequisitionService.submitRequisition(requisitionId), 'Submitted for approval.');
  const approvePr = () =>
    run(() => purchaseRequisitionService.approveRequisition(requisitionId, approvalComment || undefined), 'Requisition approved.');
  const canCancel = ['draft', 'pending_approval', 'approved', 'rejected'].includes(requisition.status);
  const canEdit = requisition.status === 'draft' || requisition.status === 'rejected' || !!requisition.infoRequestMessage;

  const tabs = [
    { id: 'overview', name: 'Overview', icon: FileText },
    { id: 'items', name: 'Line Items', icon: ClipboardList },
    { id: 'approvals', name: 'Approval History', icon: FileSignature },
  ];

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getProgressPercentage = () => {
    const approvedCount = (requisition.approvalHistory ?? []).filter(h => h.action === 'approved').length;
    const totalLevels = (requisition.approvalHistory ?? []).length;
    return totalLevels ? (approvedCount / totalLevels) * 100 : 0;
  };

  const getCurrentStage = () => {
    if (requisition.status === 'draft') return 'Draft';
    if (requisition.status === 'pending_approval') {
      const pendingLevel = (requisition.approvalHistory ?? []).find(h => h.action === 'pending');
      return pendingLevel ? `Pending ${pendingLevel.level} Approval` : 'Pending Approval';
    }
    if (requisition.status === 'approved') return 'Approved';
    if (requisition.status === 'rejected') return 'Rejected';
    if (requisition.status === 'converted_to_po') return 'PO Created';
    return 'Cancelled';
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading requisition...</div>)}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex items-center justify-between">
          <span>{loadError}</span>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setReloadKey((k) => k + 1)}
            className="ml-3"
          >
            Retry
          </Button>
        </div>
      )}
      {notFound && !isLoading && (<div className="mb-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-700">Requisition not found.</div>)}
      {!isLoading && !notFound && (
      <>
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/procurement/requisitions')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Requisitions</span>
        </button>

        {/* Requisition Header Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-start space-x-3">
              <div>
                <div className="flex items-center space-x-3 mb-2">
                  <h1 className="text-xl font-semibold text-gray-900">{requisition.prNumber}</h1>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${statusColors[requisition.status]}`}>
                    {(requisition.status ?? '').replace(/_/g, ' ').toUpperCase()}
                  </span>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${priorityColors[requisition.priority]}`}>
                    {(requisition.priority ?? '').toUpperCase()} PRIORITY
                  </span>
                </div>
                <p className="text-sm text-gray-600 mb-2">Requested by {requisition.requestedBy} - {requisition.requesterDepartment} Department</p>
                <div className="flex items-center space-x-3 text-sm text-gray-500">
                  <span className="flex items-center">
                    <Calendar className="h-4 w-4 mr-1" />
                    Request Date: {requisition.requestDate}
                  </span>
                  <span className="flex items-center">
                    <Clock className="h-4 w-4 mr-1" />
                    Required By: {requisition.requiredByDate}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <Button
                  onClick={() => router.push(`/procurement/requisitions/edit/${requisitionId}`)}
                >
                  <Edit />
                  <span>Edit</span>
                </Button>
              )}
              {(requisition.status === 'draft' || (requisition.status === 'pending_approval' && !!requisition.infoRequestMessage)) && (
                <Button
                  onClick={submitPr}
                  disabled={busy}
                >
                  <Send />
                  <span>{requisition.status === 'draft' ? 'Submit for Approval' : 'Resubmit'}</span>
                </Button>
              )}
              {requisition.status === 'pending_approval' && !requisition.infoRequestMessage && (
                <>
                  <Button
                    onClick={approvePr}
                    disabled={busy}
                  >
                    <ThumbsUp />
                    <span>Approve</span>
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => setDialog('reject')}
                    disabled={busy}
                  >
                    <ThumbsDown />
                    <span>Reject</span>
                  </Button>
                  <Button
                    onClick={() => setDialog('info')}
                    disabled={busy}
                  >
                    <MessageSquare />
                    <span>Request Info</span>
                  </Button>
                </>
              )}
              {requisition.status === 'approved' && (
                <>
                  <Link
                    href="/rfq/add"
                    className={buttonVariants()}
                  >
                    <FileCheck />
                    <span>Create RFQ</span>
                  </Link>
                  <Button
                    onClick={() => setDialog('convert')}
                    disabled={busy}
                  >
                    <ShoppingBag />
                    <span>Create PO</span>
                  </Button>
                </>
              )}
              {requisition.status === 'converted_to_po' && requisition.linkedPOId && (
                <Link
                  href={`/procurement/purchase-orders/view/${requisition.linkedPOId}`}
                  className={buttonVariants()}
                >
                  <ShoppingBag />
                  <span>Open {requisition.linkedPO}</span>
                </Link>
              )}
              {canCancel && (
                <Button
                  variant="outline"
                  onClick={() => setDialog('cancel')}
                  disabled={busy}
                >
                  <Ban />
                  <span>Cancel</span>
                </Button>
              )}
            </div>
          </div>
          {actionError && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
          )}
          {notice && (
            <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{notice}</div>
          )}
          {requisition.infoRequestMessage && (
            <div className="mb-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
              Information requested by the approver: {requisition.infoRequestMessage}. Edit the requisition if needed, then resubmit.
            </div>
          )}
          {requisition.status === 'rejected' && requisition.rejectionReason && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              Rejected: {requisition.rejectionReason}. Edit it to reopen as a draft.
            </div>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <Package className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Total Items</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{requisition.totalItems}</p>
              <p className="text-xs text-gray-600 mt-1">Items requested</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <Banknote className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Total Value</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{formatCurrency(requisition.totalValue)}</p>
              <p className="text-xs text-gray-600 mt-1">Estimated cost</p>
            </div>

            <div className={`rounded-lg p-3 border ${requisition.priority === 'urgent' ? 'bg-red-50 border-red-200' :
                requisition.priority === 'high' ? 'bg-orange-50 border-orange-200' :
                  requisition.priority === 'medium' ? 'bg-amber-50 border-yellow-200' :
                    'bg-green-50 border-green-200'
              }`}>
              <div className="flex items-center space-x-2 mb-2">
                <TrendingUp className={`h-5 w-5 ${requisition.priority === 'urgent' ? 'text-red-600' :
                    requisition.priority === 'high' ? 'text-orange-600' :
                      requisition.priority === 'medium' ? 'text-yellow-600' :
                        'text-green-600'
                  }`} />
                <p className={`text-xs font-medium uppercase ${requisition.priority === 'urgent' ? 'text-red-600' :
                    requisition.priority === 'high' ? 'text-orange-600' :
                      requisition.priority === 'medium' ? 'text-yellow-600' :
                        'text-green-600'
                  }`}>Priority Level</p>
              </div>
              <p className={`text-xl font-semibold ${requisition.priority === 'urgent' ? 'text-red-900' :
                  requisition.priority === 'high' ? 'text-orange-900' :
                    requisition.priority === 'medium' ? 'text-yellow-900' :
                      'text-green-900'
                }`}>{(requisition.priority ?? '').toUpperCase()}</p>
              <p className={`text-xs mt-1 ${requisition.priority === 'urgent' ? 'text-red-600' :
                  requisition.priority === 'high' ? 'text-orange-600' :
                    requisition.priority === 'medium' ? 'text-yellow-600' :
                      'text-green-600'
                }`}>Priority level</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <Clock className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Days Pending</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{requisition.daysPending}</p>
              <p className="text-xs text-gray-600 mt-1">Days in approval</p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="mt-3 bg-gray-50 rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Approval Progress</h3>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${requisition.status !== 'draft' ? 'bg-green-500' : 'bg-gray-300'
                  }`}>
                  <FileText className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Draft</p>
                  <p className="text-xs text-gray-500">Created</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${requisition.status !== 'draft' ? 'bg-green-500' : 'bg-gray-300'
                }`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${requisition.status === 'pending_approval' || requisition.status === 'approved' || requisition.status === 'converted_to_po'
                    ? 'bg-yellow-500' : 'bg-gray-300'
                  }`}>
                  <Clock className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Pending Approval</p>
                  <p className="text-xs text-gray-500">In review</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${requisition.status === 'approved' || requisition.status === 'converted_to_po' ? 'bg-green-500' : 'bg-gray-300'
                }`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${requisition.status === 'approved' || requisition.status === 'converted_to_po' ? 'bg-green-500' : 'bg-gray-300'
                  }`}>
                  <CheckCircle className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Approved</p>
                  <p className="text-xs text-gray-500">Ready for PO/RFQ</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${requisition.status === 'converted_to_po' ? 'bg-green-500' : 'bg-gray-300'
                }`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${requisition.status === 'converted_to_po' ? 'bg-blue-500' : 'bg-gray-300'
                  }`}>
                  <ShoppingBag className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">RFQ/PO Created</p>
                  <p className="text-xs text-gray-500">Procurement</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${requisition.status === 'converted_to_po' ? 'bg-green-500' : 'bg-gray-300'
                }`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${requisition.status === 'converted_to_po' ? 'bg-green-500' : 'bg-gray-300'
                  }`}>
                  <CheckCircle className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Closed</p>
                  <p className="text-xs text-gray-500">Complete</p>
                </div>
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-gray-700">Progress: {getProgressPercentage().toFixed(0)}%</span>
                <span className="text-xs text-gray-600">{getCurrentStage()}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-green-500 h-2 rounded-full"
                  style={{ width: `${getProgressPercentage()}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-2">
        <div className="border-b border-gray-200 bg-white rounded-t-lg">
          <nav className="flex space-x-3 px-3">
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === tab.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                >
                  <TabIcon className="h-4 w-4" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Requisition Overview</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Requester Information */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Requester Information
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Requested By</p>
                    <p className="text-sm font-semibold text-gray-900">{requisition.requestedBy}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Email</p>
                    <p className="text-sm text-gray-900">{requisition.requesterEmail}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Department</p>
                    <p className="text-sm text-gray-900">{requisition.requesterDepartment}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Request Date</p>
                    <p className="text-sm text-gray-900">{requisition.requestDate}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Required By Date</p>
                    <p className="text-sm font-semibold text-orange-600">{requisition.requiredByDate}</p>
                  </div>
                </div>
              </div>

              {/* Budget & Cost Center */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Budget & Cost Center
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Budget Code</p>
                    <p className="text-sm font-semibold text-gray-900">{requisition.budgetCode}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Cost Center</p>
                    <p className="text-sm text-gray-900">{requisition.costCenter}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Priority</p>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${priorityColors[requisition.priority]}`}>
                      {(requisition.priority ?? '').toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Status</p>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${statusColors[requisition.status]}`}>
                      {(requisition.status ?? '').replace(/_/g, ' ').toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Delivery */}
              {deliveryRows.length > 0 && (
                <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Delivery and contact</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {deliveryRows.map(([label, value]) => (
                      <div key={label}>
                        <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
                        <p className="text-sm text-gray-900 whitespace-pre-wrap">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Purpose & Justification */}
              <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Purpose & Justification
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2">Purpose</p>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">{requisition.purpose}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2">Justification</p>
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">{requisition.justification}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Approver Details */}
              {requisition.approverName && (
                <div className="border border-gray-200 rounded-lg p-3">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                    Approver Details
                  </h3>
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Approver Name</p>
                      <p className="text-sm font-semibold text-gray-900">{requisition.approverName}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Title</p>
                      <p className="text-sm text-gray-900">{requisition.approverTitle}</p>
                    </div>
                    {requisition.approvalDate && (
                      <div>
                        <p className="text-xs font-medium text-gray-500 mb-1">Approval Date</p>
                        <p className="text-sm text-gray-900">{requisition.approvalDate}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Linked Documents */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  <FileCheck className="h-4 w-4 mr-2 text-blue-600" />
                  Linked Documents
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Linked RFQ</p>
                    {requisition.linkedRFQ ? (
                      <button
                        onClick={() => router.push('/procurement/rfq-rfp')}
                        className="text-sm text-blue-600 hover:underline font-semibold"
                      >
                        {requisition.linkedRFQ}
                      </button>
                    ) : (
                      <p className="text-sm text-gray-400 italic">Not yet created</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Linked PO</p>
                    {requisition.linkedPO ? (
                      <button
                        onClick={() => router.push('/procurement/purchase-orders')}
                        className="text-sm text-blue-600 hover:underline font-semibold"
                      >
                        {requisition.linkedPO}
                      </button>
                    ) : (
                      <p className="text-sm text-gray-400 italic">Not yet created</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Notes */}
              {requisition.notes && (
                <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                    Notes
                  </h3>
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                    <p className="text-sm text-gray-700">{requisition.notes}</p>
                  </div>
                </div>
              )}

              {/* Attachments */}
              <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Attachments
                </h3>
                <RecordAttachments entityType="purchase-requisition" entityId={requisitionId} />
              </div>
            </div>
          </div>
        )}

        {/* Line Items Tab */}
        {activeTab === 'items' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Line Items ({(requisition.items ?? []).length})</h3>
              <div className="text-right">
                <p className="text-sm text-gray-600">Total Value</p>
                <p className="text-xl font-semibold text-green-600">{formatCurrency(requisition.totalValue)}</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <DataGrid>
                <thead>
                  <tr className="border-b-2 bg-gray-50">
                    <th>Item Code</th>
                    <th>Description</th>
                    <th>Specifications</th>
                    <th>Category</th>
                    <th className="text-right">Quantity</th>
                    <th className="text-right">Unit Price</th>
                    <th className="text-right">Total</th>
                    <th>Preferred Vendor</th>
                  </tr>
                </thead>
                <tbody>
                  {(requisition.items ?? []).map((item, index) => (
                    <tr key={item.id} className={`border-b border-gray-200 hover:bg-gray-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                      <td className="font-medium text-blue-600">{item.itemCode}</td>
                      <td className="text-gray-900 font-semibold">{item.description}</td>
                      <td className="text-gray-600 max-w-xs">{item.specifications}</td>
                      <td>
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${categoryColors[item.category.toLowerCase().replace(/ /g, '_')] ?? 'bg-gray-100 text-gray-700'}`}>
                          {(item.category ?? '').replace(/_/g, ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="text-right font-semibold text-gray-900">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="text-right text-gray-900">{formatCurrency(item.estimatedUnitPrice)}</td>
                      <td className="text-right font-semibold text-green-600">{formatCurrency(item.estimatedTotal)}</td>
                      <td className="text-gray-900">{item.preferredVendor}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 bg-gray-50">
                    <td colSpan={6} className="text-right font-semibold text-gray-900">
                      Grand Total:
                    </td>
                    <td className="text-right text-base font-semibold text-green-600">
                      {formatCurrency(requisition.totalValue)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </DataGrid>
            </div>
          </div>
        )}

        {/* Approval History Tab */}
        {activeTab === 'approvals' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Approval History</h3>
              <span className="text-sm text-gray-600">Multi-level approval workflow</span>
            </div>

            <div className="space-y-2">
              {(requisition.approvalHistory ?? []).map((history, index) => {
                const isLast = index === (requisition.approvalHistory ?? []).length - 1;

                return (
                  <div key={history.id} className="relative">
                    {!isLast && (
                      <div className="absolute left-5 top-12 bottom-0 w-0.5 bg-gray-300"></div>
                    )}

                    <div className="flex items-start space-x-3">
                      <div className={`h-10 w-10 rounded-full flex items-center justify-center border-2 flex-shrink-0 ${history.action === 'approved' ? 'bg-green-100 text-green-700 border-green-300' :
                          history.action === 'rejected' ? 'bg-red-100 text-red-700 border-red-300' :
                            history.action === 'submitted' ? 'bg-blue-100 text-blue-700 border-blue-300' :
                              'bg-yellow-100 text-yellow-700 border-yellow-300'
                        }`}>
                        {history.action === 'approved' && <ThumbsUp className="h-4 w-4" />}
                        {history.action === 'rejected' && <ThumbsDown className="h-4 w-4" />}
                        {history.action === 'submitted' && <Send className="h-4 w-4" />}
                        {history.action === 'pending' && <Clock className="h-4 w-4" />}
                      </div>

                      <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <div className="flex items-center space-x-2 mb-1">
                              <span className={`px-2 py-1 text-xs font-semibold rounded ${actionColors[history.action]}`}>
                                {history.level}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">{history.approver}</h4>
                            </div>
                            <p className="text-sm text-gray-600">{history.approverTitle}</p>
                            {history.timestamp && (
                              <p className="text-xs text-gray-500 mt-1">{history.timestamp}</p>
                            )}
                          </div>
                          <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${actionColors[history.action]}`}>
                            {(history.action ?? '').toUpperCase()}
                          </span>
                        </div>
                        {history.comments && (
                          <div className="mt-3 bg-white border border-gray-200 rounded p-3">
                            <p className="text-sm text-gray-700">{history.comments}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Approval Action Panel */}
            {requisition.status === 'pending_approval' && !requisition.infoRequestMessage && (
              <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
                <h4 className="text-sm font-semibold text-gray-900 mb-2">Approval Action</h4>
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Comments (Optional)
                    </label>
                    <textarea
                      value={approvalComment}
                      onChange={(e) => setApprovalComment(e.target.value)}
                      rows={3}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Enter your comments..."
                    />
                  </div>
                  <div className="flex items-center space-x-3">
                    <Button
                      onClick={approvePr}
                      disabled={busy}
                    >
                      <ThumbsUp />
                      <span>Approve</span>
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => setDialog('reject')}
                      disabled={busy}
                    >
                      <ThumbsDown />
                      <span>Reject</span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {dialog === 'reject' && (
        <ReasonDialog
          title={`Reject ${requisition.prNumber}`}
          label="Reason"
          confirmLabel="Reject"
          required
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await purchaseRequisitionService.rejectRequisition(requisitionId, reason);
            setDialog(null);
            setNotice('Requisition rejected.');
            setReloadKey((k) => k + 1);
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
            await purchaseRequisitionService.requestInfo(requisitionId, message);
            setDialog(null);
            setNotice('Sent back to the requester for information.');
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          title={`Cancel ${requisition.prNumber}`}
          label="Reason"
          confirmLabel="Cancel requisition"
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await purchaseRequisitionService.cancelRequisition(requisitionId, reason || undefined);
            setDialog(null);
            setNotice('Requisition cancelled.');
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {dialog === 'convert' && (
        <ConvertRequisitionToPoModal
          requisitionId={requisitionId}
          prNumber={requisition.prNumber}
          onClose={() => setDialog(null)}
          onConverted={({ poId }) => router.push(`/procurement/purchase-orders/view/${poId}`)}
        />
      )}
      </>
      )}
    </div>
  );
}
