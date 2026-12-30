'use client';

import { requisitionIdByNumber, rfqIdByNumber } from '@/lib/record-by-number';
import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { purchaseOrderService, POStatus } from '@/services/purchase-order.service';
import { apiErrorMessage } from '@/services/purchase-requisition.service';
import ReasonDialog from '@/components/procurement/ReasonDialog';
import {
  ArrowLeft,
  Edit,
  Package,
  Send,
  Download,
  Calendar,
  Building2,
  Mail,
  Phone,
  MapPin,
  CheckSquare,
  Clock,
  FileText,
  Truck,
  XCircle,
  User,
  ClipboardCheck,
  CheckCircle,
  Receipt,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: 'draft' | 'sent' | 'confirmed' | 'partially_received' | 'received' | 'closed' | 'cancelled';
  vendorName: string;
  vendorGST: string;
  vendorPAN: string;
  vendorContact: string;
  vendorEmail: string;
  vendorPhone: string;
  vendorAddress: string;
  deliveryAddress: string;
  deliveryLocation: string;
  deliveryContactPerson: string;
  deliveryContactPhone: string;
  poDate: string;
  expectedDelivery: string;
  actualDelivery?: string;
  requisitionRef: string;
  rfqRef: string;
  paymentTerms: string;
  incoterms: string;
  freightTerms: string;
  buyerName: string;
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  discount: number;
  total: number;
  receivedValue: number;
  pendingAmount: number;
  notes: string;
  termsConditions: string;
}

interface POLineItem {
  id: string;
  itemCode: string;
  description: string;
  hsn: string;
  quantity: number;
  receivedQty: number;
  unit: string;
  unitPrice: number;
  taxRate: number;
  taxType: 'CGST+SGST' | 'IGST';
  discountPercent: number;
  taxAmount: number;
  total: number;
}

interface DeliverySchedule {
  id: string;
  deliveryDate: string;
  quantity: number;
  location: string;
  status: 'pending' | 'partial' | 'completed';
  deliveredQty: number;
}

interface QualitySpec {
  id: string;
  parameter: string;
  specification: string;
  testMethod: string;
  acceptanceCriteria: string;
}

interface ActivityLog {
  id: string;
  date: string;
  action: string;
  description: string;
  performedBy: string;
  icon: any;
  color: string;
}

const emptyPurchaseOrder: PurchaseOrder = {
  id: '',
  poNumber: '',
  status: 'draft',
  vendorName: '',
  vendorGST: '',
  vendorPAN: '',
  vendorContact: '',
  vendorAddress: '',
  deliveryAddress: '',
  deliveryLocation: '',
  deliveryContactPerson: '',
  deliveryContactPhone: '',
  vendorEmail: '',
  vendorPhone: '',
  poDate: '',
  expectedDelivery: '',
  actualDelivery: '',
  requisitionRef: '',
  rfqRef: '',
  paymentTerms: '',
  incoterms: '',
  freightTerms: '',
  buyerName: '',
  subtotal: 0,
  cgst: 0,
  sgst: 0,
  igst: 0,
  discount: 0,
  total: 0,
  receivedValue: 0,
  pendingAmount: 0,
  notes: '',
  termsConditions: '',
};

const statusConfig = {
  draft: { color: 'bg-gray-100 text-gray-700 border-gray-300', icon: FileText, label: 'Draft' },
  sent: { color: 'bg-blue-100 text-blue-700 border-blue-300', icon: Send, label: 'Sent to Vendor' },
  confirmed: { color: 'bg-purple-100 text-purple-700 border-purple-300', icon: CheckSquare, label: 'Confirmed' },
  partially_received: { color: 'bg-yellow-100 text-yellow-700 border-yellow-300', icon: Clock, label: 'Partially Received' },
  received: { color: 'bg-green-100 text-green-700 border-green-300', icon: CheckCircle, label: 'Fully Received' },
  closed: { color: 'bg-gray-100 text-gray-700 border-gray-300', icon: CheckCircle, label: 'Closed' },
  cancelled: { color: 'bg-red-100 text-red-700 border-red-300', icon: XCircle, label: 'Cancelled' },
};

const deliveryStatusConfig = {
  pending: { color: 'bg-gray-100 text-gray-700', label: 'Pending' },
  partial: { color: 'bg-yellow-100 text-yellow-700', label: 'Partial' },
  completed: { color: 'bg-green-100 text-green-700', label: 'Completed' },
};

const getProgressStages = (status: PurchaseOrder['status']) => {
  const stageOrder = ['draft', 'sent', 'confirmed', 'partially_received', 'received', 'closed'];
  const currentIndex = stageOrder.indexOf(status);

  return [
    { id: 'draft', name: 'Draft', completed: currentIndex > 0, current: status === 'draft' },
    { id: 'sent', name: 'Sent', completed: currentIndex > 1, current: status === 'sent' },
    { id: 'confirmed', name: 'Confirmed', completed: currentIndex > 2, current: status === 'confirmed' },
    { id: 'partially_received', name: 'Partially Received', completed: currentIndex > 3, current: status === 'partially_received' },
    { id: 'received', name: 'Received', completed: currentIndex > 4, current: status === 'received' },
    { id: 'closed', name: 'Closed', completed: status === 'closed', current: status === 'closed' },
  ];
};

export default function ViewPurchaseOrderPage() {
  // The document decides the sign; a new one follows the company.
  const [docCurrency, setDocCurrency] = useState<string>();
  const router = useRouter();
  const params = useParams();
  const poId = params.id as string;

  const [po, setPo] = useState<PurchaseOrder>(emptyPurchaseOrder);
  const [lineItems, setLineItems] = useState<POLineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rawStatus, setRawStatus] = useState<POStatus | ''>('');
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'send' | 'cancel'>(null);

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

  /** The order keeps the number of the requisition and RFQ; their pages open by id. */
  const openLinked = async (number: string, idOf: (n: string) => Promise<string | null>, page: string) => {
    setActionError(null);
    try {
      const id = await idOf(number);
      if (id) router.push(`${page}/${id}`);
      else setActionError(`${number} was not found. It may have been removed.`);
    } catch (err) {
      setActionError(apiErrorMessage(err, `Could not open ${number}`));
    }
  };

  const deliverySchedule: DeliverySchedule[] = [];
  const qualitySpecs: QualitySpec[] = [];
  const activityLog: ActivityLog[] = [];

  useEffect(() => {
    let cancelled = false;
    const poStatusMap: Record<string, PurchaseOrder['status']> = {
      Draft: 'draft', Rejected: 'draft', 'Pending Approval': 'draft', Approved: 'confirmed', 'Sent to Vendor': 'sent',
      'Partially Received': 'partially_received', 'Fully Received': 'received', Closed: 'closed', Cancelled: 'cancelled',
    };
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await purchaseOrderService.getPurchaseOrderById(poId)) as any;
        setDocCurrency((raw as { currency?: string } | null)?.currency);
        if (!cancelled && raw) {
          setRawStatus(raw.status);
          setPo((prev) => ({
            ...prev,
            id: raw.id ?? prev.id,
            poNumber: raw.poNumber ?? prev.poNumber,
            status: poStatusMap[raw.status] ?? prev.status,
            vendorName: raw.vendorName ?? prev.vendorName,
            vendorContact: raw.vendorContactPerson ?? prev.vendorContact,
            vendorEmail: raw.vendorEmail ?? prev.vendorEmail,
            vendorPhone: raw.vendorPhone ?? prev.vendorPhone,
            vendorAddress: raw.vendorAddress ?? prev.vendorAddress,
            deliveryAddress: raw.deliveryAddress ?? prev.deliveryAddress,
            deliveryLocation: raw.deliveryLocation ?? prev.deliveryLocation,
            deliveryContactPerson: raw.deliveryContactPerson ?? prev.deliveryContactPerson,
            deliveryContactPhone: raw.deliveryContactPhone ?? prev.deliveryContactPhone,
            poDate: raw.orderDate ?? raw.poDate ?? prev.poDate,
            expectedDelivery: raw.deliveryDate ?? prev.expectedDelivery,
            requisitionRef: raw.prNumber ?? raw.prReference ?? prev.requisitionRef,
            rfqRef: raw.rfqNumber ?? raw.rfqReference ?? prev.rfqRef,
            paymentTerms: raw.paymentTerms ?? prev.paymentTerms,
            subtotal: raw.subtotal != null ? Number(raw.subtotal) : prev.subtotal,
            discount: raw.discountAmount != null ? Number(raw.discountAmount) : prev.discount,
            total: raw.totalAmount != null ? Number(raw.totalAmount) : prev.total,
            notes: raw.notes ?? prev.notes,
            termsConditions: raw.terms ?? prev.termsConditions,
          }));
          if (Array.isArray(raw.items) && (raw.items ?? []).length) {
            setLineItems((raw.items ?? []).map((it: any, idx: number) => ({
              id: it.id ?? String(idx),
              itemCode: it.itemCode ?? '',
              description: it.itemName ?? it.description ?? '',
              hsn: it.hsn ?? it.hsnCode ?? '',
              quantity: Number(it.quantity ?? it.orderedQuantity ?? 0),
              receivedQty: Number(it.receivedQuantity ?? 0),
              unit: it.unit ?? it.uom ?? '',
              unitPrice: Number(it.unitPrice ?? 0),
              taxRate: Number(it.taxRate ?? 0),
              taxType: 'CGST+SGST' as const,
              discountPercent: Number(it.discountPercentage ?? it.discount ?? 0),
              taxAmount: Number(it.taxAmount ?? 0),
              total: Number(it.totalAmount ?? 0), currency: it.currency ?? raw.currency,
            })));
          }
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load purchase order');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [poId, reloadKey]);

  const [activeTab, setActiveTab] = useState<'overview' | 'line_items' | 'delivery_qc'>('overview');

  const statusInfo = statusConfig[po.status];
  const StatusIcon = statusInfo.icon;
  const progressStages = getProgressStages(po.status);

  const tabs = [
    { id: 'overview', name: 'Overview', icon: FileText },
    { id: 'line_items', name: 'Line Items', icon: Package },
    { id: 'delivery_qc', name: 'Delivery & QC', icon: Truck },
  ];

  const deliveryStatus =
    po.receivedValue === 0 ? 'Not Started' :
    po.receivedValue >= po.total ? 'Completed' :
    'In Progress';

  const deliveryStatusColor =
    deliveryStatus === 'Not Started' ? 'text-gray-600' :
    deliveryStatus === 'Completed' ? 'text-green-600' :
    'text-yellow-600';

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading purchase order...</div>)}
      {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/procurement/purchase-orders')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Purchase Orders</span>
        </button>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {/* PO Header Info */}
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-start space-x-3 flex-1">
              <div className="flex-1">
                <h1 className="text-xl font-semibold text-gray-900">{po.poNumber}</h1>
                <div className="flex items-center space-x-3 mt-2">
                  <div className="flex items-center space-x-2">
                    <Building2 className="h-4 w-4 text-gray-400" />
                    <span className="text-base text-gray-600">{po.vendorName}</span>
                  </div>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${statusInfo.color}`}>
                    <StatusIcon className="h-4 w-4 inline mr-1" />
                    {statusInfo.label}
                  </span>
                </div>
                <div className="flex items-center space-x-3 mt-2">
                  <span className="text-sm text-gray-500">GST: {po.vendorGST}</span>
                  <span className="text-gray-400">•</span>
                  <span className="text-sm text-gray-500">PAN: {po.vendorPAN}</span>
                  <span className="text-gray-400">•</span>
                  <span className="text-sm text-gray-500">Buyer: {po.buyerName}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(rawStatus === 'Draft' || rawStatus === 'Rejected') && (
                <>
                  <Button
                    onClick={() => router.push(`/procurement/orders/edit/${poId}`)}
                  >
                    <Edit />
                    <span>Edit</span>
                  </Button>
                  <Button
                    onClick={() => run(() => purchaseOrderService.submitPurchaseOrder(poId), 'Submitted for approval.')}
                    disabled={busy}
                  >
                    <Send />
                    <span>Submit for Approval</span>
                  </Button>
                </>
              )}
              {rawStatus === 'Pending Approval' && (
                <Button
                  onClick={() => run(() => purchaseOrderService.approvePurchaseOrder(poId), 'Purchase order approved and committed to budget.')}
                  disabled={busy}
                >
                  <CheckSquare />
                  <span>Approve</span>
                </Button>
              )}
              {rawStatus === 'Approved' && (
                <Button
                  onClick={() => setDialog('send')}
                  disabled={busy}
                >
                  <Send />
                  <span>Send to Vendor</span>
                </Button>
              )}
              {['Approved', 'Sent to Vendor', 'Partially Received'].includes(rawStatus) && (
                <Link
                  href="/procurement/grn/add"
                  className={buttonVariants()}
                >
                  <Package />
                  <span>Create GRN</span>
                </Link>
              )}
              <Button
                onClick={() => window.print()}
              >
                <Download />
                <span>Print / PDF</span>
              </Button>
              {['Draft', 'Pending Approval', 'Rejected', 'Approved', 'Sent to Vendor'].includes(rawStatus) && (
                <Button
                  variant="destructive"
                  onClick={() => setDialog('cancel')}
                  disabled={busy}
                >
                  <XCircle />
                  <span>Cancel PO</span>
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
          {rawStatus && (
            <p className="mb-2 text-sm text-gray-600">Status: <span className="font-medium">{rawStatus}</span></p>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">PO Amount</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(po.total ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Received Value</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(po.receivedValue ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Pending Amount</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(po.pendingAmount ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-purple-600 mb-1">Delivery Status</p>
              <p className={`text-base font-semibold ${deliveryStatusColor}`}>{deliveryStatus}</p>
              <p className="text-xs text-purple-600 mt-1">{percentText(po.receivedValue, po.total, 1)}% completed</p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Purchase Order Progress</h3>
            <div className="relative">
              <div className="flex items-center justify-between">
                {progressStages.map((stage, index) => {
                  const isLast = index === progressStages.length - 1;

                  return (
                    <div key={stage.id} className="flex items-center flex-1">
                      <div className="flex flex-col items-center relative z-10">
                        <div className={`h-12 w-12 rounded-full flex items-center justify-center border-2 ${
                          stage.completed
                            ? 'bg-green-500 border-green-600'
                            : stage.current
                            ? 'bg-blue-500 border-blue-600 ring-4 ring-blue-200'
                            : 'bg-gray-200 border-gray-300'
                        }`}>
                          {stage.completed ? (
                            <CheckCircle className="h-4 w-4 text-white" />
                          ) : stage.current ? (
                            <Clock className="h-4 w-4 text-white" />
                          ) : (
                            <div className="h-3 w-3 bg-gray-400 rounded-full"></div>
                          )}
                        </div>
                        <div className="mt-2 text-center">
                          <p className={`text-xs font-semibold ${
                            stage.current ? 'text-blue-900' : 'text-gray-700'
                          }`}>
                            {stage.name}
                          </p>
                        </div>
                      </div>

                      {!isLast && (
                        <div className={`flex-1 h-1 mx-2 rounded ${
                          stage.completed ? 'bg-green-500' : 'bg-gray-300'
                        }`}></div>
                      )}
                    </div>
                  );
                })}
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
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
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
            {/* Vendor and PO Information */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Vendor Details */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Vendor Information
                </h3>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Vendor Name</p>
                    <p className="text-sm font-semibold text-gray-900">{po.vendorName}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">GST Number</p>
                      <p className="text-sm text-gray-900">{po.vendorGST}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">PAN Number</p>
                      <p className="text-sm text-gray-900">{po.vendorPAN}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Contact Person</p>
                    <div className="flex items-center space-x-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <p className="text-sm text-gray-900">{po.vendorContact}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Email</p>
                    <div className="flex items-center space-x-2">
                      <Mail className="h-4 w-4 text-gray-400" />
                      <p className="text-sm text-gray-900">{po.vendorEmail}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Phone</p>
                    <div className="flex items-center space-x-2">
                      <Phone className="h-4 w-4 text-gray-400" />
                      <p className="text-sm text-gray-900">{po.vendorPhone}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Vendor Address</p>
                    <div className="flex items-start space-x-2 mt-1">
                      <MapPin className="h-4 w-4 text-gray-400 mt-0.5" />
                      <div className="text-sm text-gray-900">
                        <p className="whitespace-pre-line">{po.vendorAddress || '—'}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* PO Details */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Purchase Order Details
                </h3>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">PO Number</p>
                    <p className="text-sm font-semibold text-gray-900">{po.poNumber}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">PO Date</p>
                      <div className="flex items-center space-x-2">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        <p className="text-sm text-gray-900">{po.poDate}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Expected Delivery</p>
                      <div className="flex items-center space-x-2">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        <p className="text-sm text-gray-900">{po.expectedDelivery}</p>
                      </div>
                    </div>
                  </div>
                  {po.actualDelivery && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Actual Delivery</p>
                      <div className="flex items-center space-x-2">
                        <CheckCircle className="h-4 w-4 text-green-400" />
                        <p className="text-sm text-green-700 font-semibold">{po.actualDelivery}</p>
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Buyer Name</p>
                    <div className="flex items-center space-x-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <p className="text-sm text-gray-900">{po.buyerName}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Payment Terms</p>
                      <p className="text-sm text-gray-900">{po.paymentTerms}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Incoterms</p>
                      <p className="text-sm text-gray-900">{po.incoterms}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Freight Terms</p>
                    <p className="text-sm text-gray-900">{po.freightTerms}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Linked Documents */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Linked Documents
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <button
                  onClick={() => openLinked(po.requisitionRef, requisitionIdByNumber, '/procurement/requisitions/view')}
                  disabled={!po.requisitionRef}
                  className="bg-gray-50 rounded-lg p-3 border border-gray-200 hover:border-blue-300 hover:bg-blue-50 text-left"
                >
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <FileText className="h-4 w-4 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500">Requisition</p>
                      <p className="text-sm font-semibold text-gray-900">{po.requisitionRef || 'None'}</p>
                    </div>
                  </div>
                </button>

                <button
                  onClick={() => openLinked(po.rfqRef, rfqIdByNumber, '/rfq/view')}
                  disabled={!po.rfqRef}
                  className="bg-gray-50 rounded-lg p-3 border border-gray-200 hover:border-blue-300 hover:bg-blue-50 text-left"
                >
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-purple-100 rounded-lg flex items-center justify-center">
                      <Receipt className="h-4 w-4 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500">RFQ Reference</p>
                      <p className="text-sm font-semibold text-gray-900">{po.rfqRef || 'None'}</p>
                    </div>
                  </div>
                </button>

                <button
                  onClick={() => router.push(`/procurement/grn?po=${po.poNumber}`)}
                  className="bg-gray-50 rounded-lg p-3 border border-gray-200 hover:border-blue-300 hover:bg-blue-50 text-left"
                >
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-green-100 rounded-lg flex items-center justify-center">
                      <Package className="h-4 w-4 text-green-600" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500">GRN Records</p>
                      <p className="text-sm font-semibold text-gray-900">View receipts</p>
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Addresses */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Delivery Address */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Delivery Address
                </h3>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-900 whitespace-pre-line">{po.deliveryAddress || '—'}</p>
                  {po.deliveryLocation && <p className="text-sm text-gray-600 mt-1">{po.deliveryLocation}</p>}
                </div>
              </div>
            </div>

            {/* Notes and Terms */}
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Special Instructions
                </h3>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-900 whitespace-pre-line">{po.notes}</p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Terms & Conditions
                </h3>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-900 whitespace-pre-line">{po.termsConditions}</p>
                </div>
              </div>
            </div>

            {/* Activity Timeline */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Activity Timeline
              </h3>
              <div className="space-y-2">
                {activityLog.map((activity, index) => {
                  const ActivityIcon = activity.icon;
                  const isLast = index === activityLog.length - 1;

                  return (
                    <div key={activity.id} className="relative">
                      {!isLast && (
                        <div className="absolute left-5 top-12 bottom-0 w-0.5 bg-gray-300"></div>
                      )}

                      <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 text-gray-400">
                          <ActivityIcon className="h-4 w-4" />
                        </div>

                        <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-gray-900">{activity.action}</h4>
                              <p className="text-sm text-gray-600 mt-1">{activity.description}</p>
                            </div>
                            <div className="text-right ml-4">
                              <p className="text-xs text-gray-500">{activity.date}</p>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mt-2">By {activity.performedBy}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Line Items Tab */}
        {activeTab === 'line_items' && (
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Purchase Order Line Items</h3>
            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <DataGrid>
                  <thead>
                    <tr>
                      <th>Item Details</th>
                      <th>HSN Code</th>
                      <th className="text-center">Ordered Qty</th>
                      <th className="text-center">Received Qty</th>
                      <th>Unit</th>
                      <th className="text-right">Unit Price</th>
                      <th className="text-right">Discount</th>
                      <th className="text-right">GST</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineItems.map((item) => {
                      const receivedPercent = (item.receivedQty / item.quantity) * 100;
                      return (
                        <tr key={item.id}>
                          <td>
                            <div>
                              <p className="font-semibold text-gray-900">{item.itemCode}</p>
                              <p className="text-xs text-gray-500 mt-1">{item.description}</p>
                            </div>
                          </td>
                          <td className="text-gray-900">{item.hsn}</td>
                          <td className="text-center">
                            <p className="font-semibold text-gray-900">{item.quantity}</p>
                          </td>
                          <td>
                            <div className="text-center">
                              <p className="font-semibold text-gray-900">{item.receivedQty}</p>
                              <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    receivedPercent === 100 ? 'bg-green-500' :
                                    receivedPercent > 0 ? 'bg-yellow-500' : 'bg-gray-300'
                                  }`}
                                  style={{ width: `${receivedPercent}%` }}
                                ></div>
                              </div>
                              <p className="text-xs text-gray-500 mt-0.5">{receivedPercent.toFixed(0)}%</p>
                            </div>
                          </td>
                          <td className="text-gray-900">{item.unit}</td>
                          <td className="text-gray-900 text-right">{currencySign(docCurrency)}{(item.unitPrice ?? 0).toLocaleString('en-IN')}</td>
                          <td className="text-gray-900 text-right">{item.discountPercent}%</td>
                          <td className="text-gray-900 text-right">
                            {item.taxRate}%
                            <span className="block text-xs text-gray-500">{item.taxType}</span>
                          </td>
                          <td className="font-semibold text-gray-900 text-right">{currencySign(docCurrency)}{(item.total ?? 0).toLocaleString('en-IN')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </DataGrid>
              </div>

              {/* Totals Section */}
              <div className="bg-gray-50 p-3 border-t border-gray-200">
                <div className="max-w-md ml-auto space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Subtotal:</span>
                    <span className="font-semibold text-gray-900">{currencySign(docCurrency)}{(po.subtotal ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  {po.cgst > 0 && (
                    <>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">CGST (9%):</span>
                        <span className="font-semibold text-gray-900">{currencySign(docCurrency)}{(po.cgst ?? 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">SGST (9%):</span>
                        <span className="font-semibold text-gray-900">{currencySign(docCurrency)}{(po.sgst ?? 0).toLocaleString('en-IN')}</span>
                      </div>
                    </>
                  )}
                  {po.igst > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">IGST (18%):</span>
                      <span className="font-semibold text-gray-900">{currencySign(docCurrency)}{(po.igst ?? 0).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {po.discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Discount:</span>
                      <span className="font-semibold text-red-600">-{currencySign(docCurrency)}{(po.discount ?? 0).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="border-t border-gray-300 pt-2 mt-2">
                    <div className="flex justify-between">
                      <span className="text-base font-semibold text-gray-900">Total Amount:</span>
                      <span className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(po.total ?? 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  <div className="flex justify-between pt-2">
                    <span className="text-sm text-gray-600">Received Value:</span>
                    <span className="text-sm font-semibold text-green-700">{currencySign(docCurrency)}{(po.receivedValue ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Pending Amount:</span>
                    <span className="text-sm font-semibold text-orange-700">{currencySign(docCurrency)}{(po.pendingAmount ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delivery & QC Tab */}
        {activeTab === 'delivery_qc' && (
          <div className="space-y-2">
            {/* Delivery Schedule */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Delivery Schedule
              </h3>
              <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <DataGrid>
                  <thead>
                    <tr>
                      <th>Delivery Date</th>
                      <th>Quantity</th>
                      <th>Delivered Qty</th>
                      <th>Location</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deliverySchedule.map((delivery) => {
                      const statusInfo = deliveryStatusConfig[delivery.status];
                      return (
                        <tr key={delivery.id}>
                          <td>
                            <div className="flex items-center space-x-2">
                              <Calendar className="h-4 w-4 text-gray-400" />
                              <span className="text-gray-900">{delivery.deliveryDate}</span>
                            </div>
                          </td>
                          <td className="font-semibold text-gray-900">{delivery.quantity} MT</td>
                          <td className="font-semibold text-gray-900">{delivery.deliveredQty} MT</td>
                          <td className="text-gray-900">{delivery.location}</td>
                          <td>
                            <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusInfo.color}`}>
                              {statusInfo.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </DataGrid>
              </div>
            </div>

            {/* Quality Specifications */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                <ClipboardCheck className="h-4 w-4 mr-2 text-blue-600" />
                Quality Specifications & Inspection Requirements
              </h3>
              <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <DataGrid>
                  <thead>
                    <tr>
                      <th>Parameter</th>
                      <th>Specification</th>
                      <th>Test Method</th>
                      <th>Acceptance Criteria</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qualitySpecs.map((spec) => (
                      <tr key={spec.id}>
                        <td className="font-semibold text-gray-900">{spec.parameter}</td>
                        <td className="text-gray-900">{spec.specification}</td>
                        <td className="text-gray-900">{spec.testMethod}</td>
                        <td className="text-gray-900">{spec.acceptanceCriteria}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>

            {/* Delivery Instructions */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Delivery & Inspection Instructions
              </h3>
              <div className="bg-white rounded-lg p-3 border border-gray-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-2">Packaging Requirements</h4>
                    <ul className="space-y-2 text-sm text-gray-700">
                      <li className="flex items-start space-x-2">
                        <CheckSquare className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span>Materials must be properly bundled and secured</span>
                      </li>
                      <li className="flex items-start space-x-2">
                        <CheckSquare className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span>Weather-proof packaging required for outdoor storage</span>
                      </li>
                      <li className="flex items-start space-x-2">
                        <CheckSquare className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span>Clear labeling with item code, quantity, and heat number</span>
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-2">Inspection Process</h4>
                    <ul className="space-y-2 text-sm text-gray-700">
                      <li className="flex items-start space-x-2">
                        <CheckSquare className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span>Pre-dispatch inspection at vendor facility mandatory</span>
                      </li>
                      <li className="flex items-start space-x-2">
                        <CheckSquare className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span>Test certificates (TC) to accompany each delivery</span>
                      </li>
                      <li className="flex items-start space-x-2">
                        <CheckSquare className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span>QC team inspection within 24 hours of delivery</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Delivery Address */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Delivery Location Details
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Delivery Address</h4>
                  <div className="text-sm text-gray-900 space-y-1">
                    <p className="whitespace-pre-line">{po.deliveryAddress || '—'}</p>
                    {po.deliveryLocation && <p className="text-gray-600">{po.deliveryLocation}</p>}
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Site Contact</h4>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <span className="text-sm text-gray-900">{po.deliveryContactPerson || '—'}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Phone className="h-4 w-4 text-gray-400" />
                      <span className="text-sm text-gray-900">{po.deliveryContactPhone || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {dialog === 'send' && (
        <ReasonDialog
          title={`Send ${po.poNumber} to ${po.vendorName}`}
          label="Sent to (email or contact; blank = vendor)"
          confirmLabel="Mark as sent"
          tone="primary"
          onClose={() => setDialog(null)}
          onConfirm={async (sentTo) => {
            await purchaseOrderService.sendToVendor(poId, sentTo || undefined);
            setDialog(null);
            setNotice('Marked as sent to the vendor.');
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          title={`Cancel ${po.poNumber}`}
          label="Reason"
          confirmLabel="Cancel PO"
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await purchaseOrderService.cancelPurchaseOrder(poId, reason || undefined);
            setDialog(null);
            setNotice('Purchase order cancelled; any budget commitment was released.');
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
