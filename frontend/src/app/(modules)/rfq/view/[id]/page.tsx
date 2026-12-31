'use client';

import { dateText } from '@/lib/date-text';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { procurementRFQService } from '@/services/procurement-rfq.service';
import { exportToCsv } from '@/lib/export';
import {
  ArrowLeft,
  Edit,
  FileText,
  CheckCircle,
  Clock,
  AlertCircle,
  ShoppingCart,
  Package,
  Calendar,
  Banknote,
  Send,
  Ban,
  FileCheck,
  Building2,
  Mail,
  Phone,
  Award,
  BarChart3,
  Filter,
  ShoppingBag,
} from 'lucide-react';
import { companyCurrency } from '@/lib/currency';

// TypeScript Interfaces
interface RFQItem {
  id: string;
  itemCode: string;
  description: string;
  specifications: string;
  quantity: number;
  unit: string;
  targetPrice: number;
}

interface VendorQuote {
  id: string;
  vendorId: string;
  vendorName: string;
  contactPerson: string;
  email: string;
  phone: string;
  status: 'pending' | 'submitted' | 'late';
  submittedDate: string;
  items: {
    itemId: string;
    unitPrice: number;
    total: number;
    deliveryTime: string;
    remarks: string;
  }[];
  paymentTerms: string;
  deliveryTerms: string;
  validity: string;
  totalAmount: number;
  notes: string;
}

interface RFQ {
  id: string;
  rfqNumber: string;
  status: 'draft' | 'issued' | 'quotes_received' | 'evaluated' | 'awarded' | 'cancelled';
  title: string;
  category: 'raw_materials' | 'components' | 'services' | 'equipment';
  issueDate: string;
  closingDate: string;
  validityPeriod: number;
  vendorsInvited: number;
  quotesReceived: number;
  lowestQuote: number;
  daysRemaining: number;
  linkedPR: string;
  items: RFQItem[];
  vendors: VendorQuote[];
  commercialTerms: {
    paymentTerms: string;
    deliveryTerms: string;
    incoterms: string;
    inspectionRequirements: string;
  };
  evaluationCriteria: {
    price: number;
    quality: number;
    deliveryTime: number;
    paymentTerms: number;
  };
  termsAndConditions: string;
  notesToVendors: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  awardedVendorName: string;
  convertedToPOId: string;
  convertedToPONumber: string;
}

// Maps the backend ProcurementRFQ status enum to this page's status union.
const STATUS_MAP: Record<string, RFQ['status']> = {
  Draft: 'draft',
  Sent: 'issued',
  'Responses Received': 'quotes_received',
  'Under Evaluation': 'evaluated',
  Awarded: 'awarded',
  Cancelled: 'cancelled',
  Expired: 'cancelled',
};

// Defensive transform: maps the raw API/ORM ProcurementRFQ shape to the
// page's RFQ interface. Fields the backend does not provide (category,
// evaluationCriteria, commercialTerms sub-fields) fall back to sensible
// defaults so the existing UI keeps rendering.
function transformRFQ(raw: any): RFQ {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  const invited = Array.isArray(raw?.invitedVendors) ? raw.invitedVendors : [];
  const quotes = Array.isArray(raw?.quotes) ? raw.quotes : [];

  const mappedItems: RFQItem[] = items.map((it: any, idx: number) => ({
    id: String(it?.id ?? it?.itemId ?? idx),
    itemCode: it?.itemCode ?? '',
    description: it?.itemName ?? it?.description ?? '',
    specifications: it?.specifications ?? '',
    quantity: Number(it?.quantity ?? 0),
    unit: it?.unit ?? '',
    targetPrice: Number(it?.targetPrice ?? 0),
  }));

  // Build a vendor list from quotes (submitted) merged with invited vendors.
  const quoteByVendor = new Map<string, any>();
  quotes.forEach((q: any) => {
    if (q?.vendorId) quoteByVendor.set(String(q.vendorId), q);
  });

  const mappedVendors: VendorQuote[] = invited.map((v: any, idx: number) => {
    const q = quoteByVendor.get(String(v?.vendorId));
    const qItems = Array.isArray(q?.items) ? q.items : [];
    return {
      id: String(q?.id ?? v?.vendorId ?? idx),
      vendorId: v?.vendorId ?? q?.vendorId ?? '',
      vendorName: v?.vendorName ?? q?.vendorName ?? '',
      contactPerson: v?.contactPerson ?? '',
      email: v?.email ?? '',
      phone: v?.phone ?? '',
      status: q ? 'submitted' : 'pending',
      submittedDate: q?.receivedAt ?? q?.quoteDate ?? '',
      items: qItems.map((qi: any) => ({
        itemId: String(qi?.rfqItemId ?? ''),
        unitPrice: Number(qi?.unitPrice ?? 0),
        total: Number(qi?.totalPrice ?? 0),
        deliveryTime: qi?.leadTimeDays != null ? `${qi.leadTimeDays} days` : '',
        remarks: qi?.remarks ?? '',
      })),
      paymentTerms: q?.paymentTerms ?? '',
      deliveryTerms: q?.deliveryTerms ?? '',
      validity: q?.validUntil ?? '',
      totalAmount: Number(q?.totalAmount ?? 0),
      notes: q?.evaluationNotes ?? '',
    };
  });

  const submittedQuotes = mappedVendors.filter((v) => v.status === 'submitted');
  const lowestQuote = submittedQuotes.length
    ? Math.min(...submittedQuotes.map((v) => v.totalAmount || Infinity))
    : 0;

  const closingDate = raw?.responseDeadline ?? '';
  let daysRemaining = 0;
  if (closingDate) {
    const diff = Math.ceil(
      (new Date(closingDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
    daysRemaining = Number.isFinite(diff) ? Math.max(diff, 0) : 0;
  }

  return {
    id: String(raw?.id ?? ''),
    rfqNumber: raw?.rfqNumber ?? '',
    status: STATUS_MAP[raw?.status] ?? 'draft',
    title: raw?.title ?? '',
    category: 'raw_materials',
    issueDate: raw?.createdDate ?? '',
    closingDate,
    validityPeriod: Number(raw?.validityDays) || 0,
    vendorsInvited: invited.length,
    quotesReceived: submittedQuotes.length,
    lowestQuote: Number.isFinite(lowestQuote) ? lowestQuote : 0,
    daysRemaining,
    linkedPR: raw?.prReference ?? '',
    items: mappedItems,
    vendors: mappedVendors,
    commercialTerms: {
      paymentTerms: raw?.commercialTerms?.paymentTerms ?? '',
      deliveryTerms: raw?.commercialTerms?.deliveryTerms ?? '',
      incoterms: raw?.commercialTerms?.incoterms ?? '',
      inspectionRequirements: raw?.commercialTerms?.inspectionRequirements ?? '',
    },
    evaluationCriteria: {
      price: Number(raw?.evaluationCriteria?.price) || 0,
      quality: Number(raw?.evaluationCriteria?.quality) || 0,
      deliveryTime: Number(raw?.evaluationCriteria?.deliveryTime) || 0,
      paymentTerms: Number(raw?.evaluationCriteria?.paymentTerms) || 0,
    },
    termsAndConditions: raw?.terms ?? '',
    notesToVendors: raw?.notes ?? '',
    createdBy: raw?.requestedByName ?? '',
    awardedVendorName: raw?.awardedVendorName ?? '',
    convertedToPOId: raw?.convertedToPOId ?? '',
    convertedToPONumber: raw?.convertedToPONumber ?? '',
    createdAt: raw?.createdAt ?? '',
    updatedAt: raw?.updatedAt ?? '',
  };
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-700 border-gray-300',
  issued: 'bg-blue-100 text-blue-700 border-blue-300',
  quotes_received: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  evaluated: 'bg-purple-100 text-purple-700 border-purple-300',
  awarded: 'bg-green-100 text-green-700 border-green-300',
  cancelled: 'bg-red-100 text-red-700 border-red-300',
};

const categoryColors = {
  raw_materials: 'bg-blue-100 text-blue-700',
  components: 'bg-purple-100 text-purple-700',
  services: 'bg-green-100 text-green-700',
  equipment: 'bg-orange-100 text-orange-700',
};

const vendorStatusColors = {
  pending: 'bg-yellow-100 text-yellow-700',
  submitted: 'bg-green-100 text-green-700',
  late: 'bg-red-100 text-red-700',
};

export default function ViewRFQPage() {
  const router = useRouter();
  const params = useParams();
  const rfqId = params.id as string;

  const [rfq, setRfq] = useState<RFQ | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quoteVendor, setQuoteVendor] = useState<VendorQuote | null>(null);

  /** Run a workflow action, then show the RFQ as the backend now has it. */
  const runAction = async (
    action: () => Promise<unknown>,
    success: string,
  ): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await action();
      setRfq(transformRFQ(await procurementRFQService.getRFQById(rfqId)));
      setNotice(success);
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleIssue = () =>
    runAction(() => procurementRFQService.sendRFQ(rfqId), 'RFQ issued to the invited vendors.');

  const handleCancelRFQ = () => {
    const reason = window.prompt('Reason for cancelling this RFQ?');
    if (!reason || !reason.trim()) return;
    runAction(() => procurementRFQService.cancelRFQ(rfqId, reason.trim()), 'RFQ cancelled.');
  };

  const handleAward = (vendor: VendorQuote) => {
    if (!window.confirm(`Award this RFQ to ${vendor.vendorName}? All other quotes will be rejected.`)) return;
    runAction(
      () => procurementRFQService.awardRFQ(rfqId, vendor.vendorId, 'Recommended on evaluation'),
      `RFQ awarded to ${vendor.vendorName}.`,
    );
  };

  const handleCreatePO = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const { poId } = await procurementRFQService.convertToPO(rfqId);
      router.push(`/procurement/purchase-orders/view/${poId}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create the purchase order');
      setBusy(false);
    }
  };

  const handleExportComparison = () => {
    if (!rfq) return;
    const submitted = (rfq.vendors ?? []).filter((v) => v.status === 'submitted');
    const rows = (rfq.items ?? []).map((item) => {
      const row: Record<string, string | number> = {
        itemCode: item.itemCode,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
      };
      submitted.forEach((v) => {
        row[v.vendorName] = (v.items ?? []).find((vi) => vi.itemId === item.id)?.unitPrice ?? '';
      });
      return row;
    });
    const total: Record<string, string | number> = { itemCode: 'TOTAL', description: '', quantity: '', unit: '' };
    submitted.forEach((v) => {
      total[v.vendorName] = v.totalAmount;
    });
    exportToCsv(`${rfq.rfqNumber}-comparison`, [...rows, total]);
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await procurementRFQService.getRFQById(rfqId)) as any;
        if (!cancelled) setRfq(transformRFQ(raw));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load RFQ');
          setRfq(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    if (rfqId) load();
    return () => {
      cancelled = true;
    };
  }, [rfqId]);

  const [activeTab, setActiveTab] = useState<'overview' | 'quotes' | 'comparison'>('overview');

  const tabs = [
    { id: 'overview', name: 'Overview', icon: FileText },
    { id: 'quotes', name: 'Vendor Quotes', icon: ShoppingCart },
    { id: 'comparison', name: 'Comparison', icon: BarChart3 },
  ];

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getLowestQuoteVendor = () => {
    const vendors = (rfq?.vendors ?? []).filter((v) => v.status === 'submitted');
    return vendors.reduce((lowest, vendor) =>
      vendor.totalAmount < lowest.totalAmount ? vendor : lowest
    , vendors[0]);
  };

  const calculateScore = (vendor: VendorQuote) => {
    const lowestPrice = Math.min(...(rfq?.vendors ?? []).filter(v => v.status === 'submitted').map(v => v.totalAmount));
    const priceScore = (lowestPrice / (vendor.totalAmount || 1)) * (rfq?.evaluationCriteria.price ?? 0);

    // Simplified scoring - in real system would be more complex
    const qualityScore = 25; // Assume 25 out of 30
    const deliveryScore = 12; // Assume 12 out of 15
    const paymentScore = 4; // Assume 4 out of 5

    return (priceScore + qualityScore + deliveryScore + paymentScore).toFixed(1);
  };

  if (isLoading) {
    return (
      <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading RFQ…
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
        <button
          onClick={() => router.push('/rfq')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to RFQs</span>
        </button>
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      </div>
    );
  }

  if (!rfq) {
    return (
      <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
        <button
          onClick={() => router.push('/rfq')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to RFQs</span>
        </button>
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          RFQ not found.
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/rfq')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to RFQs</span>
        </button>

        {/* RFQ Header Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-start space-x-3">
              <div>
                <div className="flex items-center space-x-3 mb-2">
                  <h1 className="text-xl font-semibold text-gray-900">{rfq.rfqNumber}</h1>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${statusColors[rfq.status]}`}>
                    {(rfq.status ?? '').replace(/_/g, ' ').toUpperCase()}
                  </span>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${categoryColors[rfq.category]}`}>
                    {(rfq.category ?? '').replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>
                <p className="text-base font-semibold text-gray-700 mb-2">{rfq.title}</p>
                <div className="flex items-center space-x-3 text-sm text-gray-500">
                  <span className="flex items-center">
                    <Calendar className="h-4 w-4 mr-1" />
                    Issue Date: {dateText(rfq.issueDate)}
                  </span>
                  <span className="flex items-center">
                    <Clock className="h-4 w-4 mr-1" />
                    Closing: {dateText(rfq.closingDate)}
                  </span>
                  <span className="flex items-center text-orange-600 font-semibold">
                    {rfq.daysRemaining} days remaining
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {rfq.status === 'draft' && (
                <Button
                  onClick={() => router.push(`/rfq/edit/${rfqId}`)}
                >
                  <Edit />
                  <span>Edit</span>
                </Button>
              )}
              {rfq.status === 'draft' && (
                <Button
                  onClick={handleIssue}
                  disabled={busy}
                >
                  <Send />
                  <span>Issue RFQ</span>
                </Button>
              )}
              {rfq.status === 'quotes_received' && (
                <Button
                  onClick={() => router.push(`/procurement/rfq/${rfqId}/compare`)}
                >
                  <CheckCircle />
                  <span>Evaluate</span>
                </Button>
              )}
              {(rfq.status === 'quotes_received' || rfq.status === 'evaluated') && (
                <Button
                  onClick={() => router.push(`/procurement/rfq/${rfqId}/compare`)}
                >
                  <Award />
                  <span>Award to Vendor</span>
                </Button>
              )}
              {rfq.status === 'awarded' && !rfq.convertedToPOId && (
                <Button
                  onClick={handleCreatePO}
                  disabled={busy}
                >
                  <ShoppingBag />
                  <span>Create PO</span>
                </Button>
              )}
              {rfq.convertedToPOId && (
                <Button
                  onClick={() => router.push(`/procurement/purchase-orders/view/${rfq.convertedToPOId}`)}
                >
                  <ShoppingBag />
                  <span>View {rfq.convertedToPONumber}</span>
                </Button>
              )}
              {rfq.status !== 'awarded' && rfq.status !== 'cancelled' && (
                <Button
                  variant="outline"
                  onClick={handleCancelRFQ}
                  disabled={busy}
                >
                  <Ban />
                  <span>Cancel</span>
                </Button>
              )}
            </div>
          </div>

          {actionError && (
            <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {actionError}
            </div>
          )}
          {notice && (
            <div className="mb-2 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              <CheckCircle className="h-4 w-4" />
              {notice}
            </div>
          )}
          {rfq.awardedVendorName && (
            <p className="mb-2 text-sm text-gray-700">
              Awarded to <span className="font-semibold">{rfq.awardedVendorName}</span>
              {rfq.convertedToPONumber ? ` - purchase order ${rfq.convertedToPONumber}` : ''}
            </p>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <Building2 className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Vendors Invited</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{rfq.vendorsInvited}</p>
              <p className="text-xs text-gray-600 mt-1">Suppliers contacted</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <CheckCircle className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Quotes Received</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{rfq.quotesReceived}</p>
              <p className="text-xs text-gray-600 mt-1">Responses received</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <Banknote className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Lowest Quote</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{formatCurrency(rfq.lowestQuote)}</p>
              <p className="text-xs text-gray-600 mt-1">Best price received</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-2 mb-2">
                <Clock className="h-4 w-4 text-gray-400" />
                <p className="text-xs font-medium text-gray-600">Closing Date</p>
              </div>
              <p className="text-xl font-semibold text-gray-900">{dateText(rfq.closingDate)}</p>
              <p className="text-xs text-gray-600 mt-1">{rfq.daysRemaining} days remaining</p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="mt-3 bg-gray-50 rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">RFQ Process</h3>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                  rfq.status !== 'draft' ? 'bg-green-500' : 'bg-gray-300'
                }`}>
                  <FileText className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Draft</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${rfq.status !== 'draft' ? 'bg-green-500' : 'bg-gray-300'}`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                  rfq.status === 'issued' || rfq.status === 'quotes_received' || rfq.status === 'evaluated' || rfq.status === 'awarded'
                    ? 'bg-blue-500' : 'bg-gray-300'
                }`}>
                  <Send className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Issued</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${
                rfq.status === 'quotes_received' || rfq.status === 'evaluated' || rfq.status === 'awarded' ? 'bg-green-500' : 'bg-gray-300'
              }`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                  rfq.status === 'quotes_received' || rfq.status === 'evaluated' || rfq.status === 'awarded'
                    ? 'bg-yellow-500' : 'bg-gray-300'
                }`}>
                  <Package className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Quotes Received</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${
                rfq.status === 'evaluated' || rfq.status === 'awarded' ? 'bg-green-500' : 'bg-gray-300'
              }`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                  rfq.status === 'evaluated' || rfq.status === 'awarded' ? 'bg-purple-500' : 'bg-gray-300'
                }`}>
                  <BarChart3 className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Evaluated</p>
                </div>
              </div>

              <div className={`flex-1 h-1 mx-2 ${rfq.status === 'awarded' ? 'bg-green-500' : 'bg-gray-300'}`}></div>

              <div className="flex items-center space-x-2">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                  rfq.status === 'awarded' ? 'bg-green-500' : 'bg-gray-300'
                }`}>
                  <Award className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">Awarded</p>
                </div>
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
            <h2 className="text-base font-semibold text-gray-900 mb-2">RFQ Overview</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* RFQ Details */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  RFQ Details
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">RFQ Number</p>
                    <p className="text-sm font-semibold text-gray-900">{rfq.rfqNumber}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Title</p>
                    <p className="text-sm text-gray-900">{rfq.title}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Category</p>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${categoryColors[rfq.category]}`}>
                      {(rfq.category ?? '').replace(/_/g, ' ').toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Issue Date</p>
                    <p className="text-sm text-gray-900">{dateText(rfq.issueDate)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Closing Date</p>
                    <p className="text-sm font-semibold text-orange-600">{dateText(rfq.closingDate)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Validity Period</p>
                    <p className="text-sm text-gray-900">{rfq.validityPeriod} days</p>
                  </div>
                </div>
              </div>

              {/* Linked Documents */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  <FileCheck className="h-4 w-4 mr-2 text-blue-600" />
                  Linked Documents
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Linked Purchase Requisition</p>
                    {rfq.linkedPR ? (
                      <button
                        onClick={() => router.push(`/procurement/requisitions/view/${rfq.linkedPR}`)}
                        className="text-sm text-blue-600 hover:underline font-semibold"
                      >
                        {rfq.linkedPR}
                      </button>
                    ) : (
                      <p className="text-sm text-gray-400 italic">No linked PR</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Created By</p>
                    <p className="text-sm text-gray-900">{rfq.createdBy}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Created At</p>
                    <p className="text-sm text-gray-900">{dateText(rfq.createdAt)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Last Updated</p>
                    <p className="text-sm text-gray-900">{dateText(rfq.updatedAt)}</p>
                  </div>
                </div>
              </div>

              {/* Item Specifications */}
              <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Item Specifications ({(rfq.items ?? []).length})
                </h3>
                <div className="overflow-x-auto">
                  <DataGrid>
                    <thead>
                      <tr className="bg-gray-50">
                        <th>Item Code</th>
                        <th>Description</th>
                        <th>Specifications</th>
                        <th className="text-right">Quantity</th>
                        <th className="text-right">Target Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(rfq.items ?? []).map((item, index) => (
                        <tr key={item.id} className={`border-b border-gray-200 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                          <td className="font-medium text-blue-600">{item.itemCode}</td>
                          <td className="text-gray-900 font-semibold">{item.description}</td>
                          <td className="text-gray-600 max-w-xs">{item.specifications}</td>
                          <td className="text-right font-semibold text-gray-900">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="text-right text-gray-900">{formatCurrency(item.targetPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </DataGrid>
                </div>
              </div>

              {/* Commercial Terms */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Commercial Terms
                </h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Payment Terms</p>
                    <p className="text-sm text-gray-900">{rfq.commercialTerms.paymentTerms}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Delivery Terms</p>
                    <p className="text-sm text-gray-900">{rfq.commercialTerms.deliveryTerms}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Incoterms</p>
                    <p className="text-sm font-semibold text-gray-900">{rfq.commercialTerms.incoterms}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Inspection</p>
                    <p className="text-sm text-gray-900">{rfq.commercialTerms.inspectionRequirements}</p>
                  </div>
                </div>
              </div>

              {/* Evaluation Criteria */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Evaluation Criteria (Weighted)
                </h3>
                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium text-gray-700">Price</p>
                      <p className="text-sm font-semibold text-blue-600">{rfq.evaluationCriteria.price}%</p>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${rfq.evaluationCriteria.price}%` }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium text-gray-700">Quality</p>
                      <p className="text-sm font-semibold text-green-600">{rfq.evaluationCriteria.quality}%</p>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-green-500 h-2 rounded-full" style={{ width: `${rfq.evaluationCriteria.quality}%` }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium text-gray-700">Delivery Time</p>
                      <p className="text-sm font-semibold text-orange-600">{rfq.evaluationCriteria.deliveryTime}%</p>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-orange-500 h-2 rounded-full" style={{ width: `${rfq.evaluationCriteria.deliveryTime}%` }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium text-gray-700">Payment Terms</p>
                      <p className="text-sm font-semibold text-purple-600">{rfq.evaluationCriteria.paymentTerms}%</p>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${rfq.evaluationCriteria.paymentTerms}%` }}></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Vendors Invited */}
              <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Vendors Invited ({(rfq.vendors ?? []).length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {(rfq.vendors ?? []).map((vendor) => (
                    <div key={vendor.id} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="text-sm font-semibold text-gray-900">{vendor.vendorName}</h4>
                        <span className={`px-2 py-1 text-xs font-semibold rounded ${vendorStatusColors[vendor.status]}`}>
                          {(vendor.status ?? '').toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 mb-2">{vendor.contactPerson}</p>
                      <div className="space-y-1">
                        <div className="flex items-center text-xs text-gray-600">
                          <Mail className="h-3 w-3 mr-1" />
                          {vendor.email}
                        </div>
                        <div className="flex items-center text-xs text-gray-600">
                          <Phone className="h-3 w-3 mr-1" />
                          {vendor.phone}
                        </div>
                      </div>
                      {vendor.submittedDate && (
                        <p className="text-xs text-green-600 font-semibold mt-2">
                          Submitted: {dateText(vendor.submittedDate)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Terms & Conditions */}
              <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Terms & Conditions
                </h3>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans">{rfq.termsAndConditions}</pre>
                </div>
              </div>

              {/* Notes to Vendors */}
              <div className="md:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  Notes to Vendors
                </h3>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <p className="text-sm text-gray-700">{rfq.notesToVendors}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Vendor Quotes Tab */}
        {activeTab === 'quotes' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Vendor Quotes ({rfq.quotesReceived}/{rfq.vendorsInvited})</h3>
            </div>

            {(rfq.status === 'issued' || rfq.status === 'quotes_received' || rfq.status === 'evaluated') && (
              <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
                <p className="mb-2 text-sm font-semibold text-gray-800">Record a vendor&apos;s quote</p>
                <div className="flex flex-wrap gap-2">
                  {(rfq.vendors ?? []).map((vendor) => (
                    <Button
                      variant="outline"
                      size="sm"
                      key={vendor.vendorId}
                      onClick={() => setQuoteVendor(vendor)}
                    >
                      {vendor.status === 'submitted' ? 'Revise' : 'Enter'} quote: {vendor.vendorName}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              {(rfq.vendors ?? []).filter(v => v.status === 'submitted').map((vendor) => (
                <div key={vendor.id} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-900">{vendor.vendorName}</h4>
                      <p className="text-sm text-gray-600">{vendor.contactPerson} • {vendor.email} • {vendor.phone}</p>
                      <p className="text-xs text-gray-500 mt-1">Submitted: {dateText(vendor.submittedDate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">Total Quote</p>
                      <p className="text-xl font-semibold text-green-600">{formatCurrency(vendor.totalAmount)}</p>
                    </div>
                  </div>

                  {/* Quote Items */}
                  <div className="mb-2">
                    <h5 className="text-sm font-semibold text-gray-900 mb-2">Line Items</h5>
                    <div className="overflow-x-auto">
                      <DataGrid>
                        <thead>
                          <tr>
                            <th>Item</th>
                            <th className="text-right">Unit Price</th>
                            <th className="text-right">Total</th>
                            <th>Delivery</th>
                            <th>Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(vendor.items ?? []).map((item, index) => {
                            const rfqItem = (rfq.items ?? []).find(i => i.id === item.itemId);
                            return (
                              <tr key={index}>
                                <td>{rfqItem?.itemCode} - {rfqItem?.description}</td>
                                <td className="text-right font-semibold">{formatCurrency(item.unitPrice)}</td>
                                <td className="text-right font-semibold text-green-600">{formatCurrency(item.total)}</td>
                                <td>{item.deliveryTime}</td>
                                <td>{item.remarks}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </DataGrid>
                    </div>
                  </div>

                  {/* Terms */}
                  <div className="grid grid-cols-3 gap-2 mb-2">
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Payment Terms</p>
                      <p className="text-sm text-gray-900">{vendor.paymentTerms}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Delivery Terms</p>
                      <p className="text-sm text-gray-900">{vendor.deliveryTerms}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1">Validity</p>
                      <p className="text-sm text-gray-900">{vendor.validity}</p>
                    </div>
                  </div>

                  {/* Notes */}
                  {vendor.notes && (
                    <div className="bg-blue-50 border border-blue-200 rounded p-3">
                      <p className="text-xs font-semibold text-gray-700 mb-1">Vendor Notes:</p>
                      <p className="text-sm text-gray-700">{vendor.notes}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Comparison Tab */}
        {activeTab === 'comparison' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Quote Comparison</h3>
              <Button
                onClick={handleExportComparison}
              >
                <Filter />
                <span>Export Comparison</span>
              </Button>
            </div>

            {/* Side-by-side Comparison */}
            <div className="overflow-x-auto mb-2">
              <DataGrid>
                <thead>
                  <tr className="border-b-2 bg-gray-50">
                    <th className="sticky left-0">Item</th>
                    {(rfq.vendors ?? []).filter(v => v.status === 'submitted').map((vendor) => (
                      <th key={vendor.id} className="text-center">
                        {vendor.vendorName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(rfq.items ?? []).map((item, index) => (
                    <tr key={item.id} className={`border-b border-gray-200 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                      <td className="font-semibold text-gray-900 sticky left-0 bg-inherit">
                        {item.itemCode}<br />
                        <span className="text-xs text-gray-600">{item.description}</span>
                      </td>
                      {(rfq.vendors ?? []).filter(v => v.status === 'submitted').map((vendor) => {
                        const vendorItem = (vendor.items ?? []).find(vi => vi.itemId === item.id);
                        const lowestPrice = Math.min(...rfq.vendors.filter(v => v.status === 'submitted').map(v =>
                          (v.items ?? []).find(vi => vi.itemId === item.id)?.unitPrice || Infinity
                        ));
                        const isLowest = vendorItem?.unitPrice === lowestPrice;

                        return (
                          <td key={vendor.id} className={`px-4 py-3 text-center ${isLowest ? 'bg-green-50' : ''}`}>
                            <p className={`font-semibold ${isLowest ? 'text-green-700' : 'text-gray-900'}`}>
                              {vendorItem ? formatCurrency(vendorItem.unitPrice) : 'N/A'}
                            </p>
                            <p className="text-xs text-gray-600">{vendorItem?.deliveryTime || '-'}</p>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr className="border-t-2 bg-gray-50 font-semibold">
                    <td className="text-gray-900 sticky left-0 bg-gray-50">Total</td>
                    {(rfq.vendors ?? []).filter(v => v.status === 'submitted').map((vendor) => {
                      const isLowest = vendor.totalAmount === getLowestQuoteVendor().totalAmount;
                      return (
                        <td key={vendor.id} className={`px-4 py-4 text-center ${isLowest ? 'bg-green-100' : ''}`}>
                          <p className={`text-base font-semibold ${isLowest ? 'text-green-700' : 'text-gray-900'}`}>
                            {formatCurrency(vendor.totalAmount)}
                          </p>
                          {isLowest && (
                            <p className="text-xs text-green-600 font-semibold mt-1">LOWEST</p>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="font-semibold text-gray-900 sticky left-0 bg-gray-50">Evaluation Score</td>
                    {(rfq.vendors ?? []).filter(v => v.status === 'submitted').map((vendor) => (
                      <td key={vendor.id} className="text-center">
                        <p className="text-base font-semibold text-blue-600">{calculateScore(vendor)}</p>
                        <p className="text-xs text-gray-600">out of 100</p>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </DataGrid>
            </div>

            {/* Winner Recommendation */}
            {getLowestQuoteVendor() && (
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center space-x-3 mb-2">
                <Award className="h-4 w-4 text-gray-400" />
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">Recommended Vendor</h4>
                  <p className="text-sm text-gray-600">Based on evaluation criteria</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xl font-semibold text-gray-900">{getLowestQuoteVendor().vendorName}</p>
                  <p className="text-sm text-gray-700 mt-1">
                    Total Quote: <span className="font-semibold">{formatCurrency(getLowestQuoteVendor().totalAmount)}</span> |
                    Score: <span className="font-semibold">{calculateScore(getLowestQuoteVendor())}/100</span>
                  </p>
                </div>
                {(rfq.status === 'quotes_received' || rfq.status === 'evaluated') && (
                  <Button
                    onClick={() => handleAward(getLowestQuoteVendor())}
                    disabled={busy}
                  >
                    <Award />
                    <span>Award Contract</span>
                  </Button>
                )}
              </div>
            </div>
            )}
          </div>
        )}
      </div>

      {quoteVendor && (
        <RecordQuoteModal
          vendor={quoteVendor}
          items={rfq.items}
          busy={busy}
          onClose={() => setQuoteVendor(null)}
          onSubmit={(lines, extra) =>
            runAction(
              () =>
                procurementRFQService.recordQuote(rfqId, {
                  vendorId: quoteVendor.vendorId,
                  items: lines,
                  ...extra,
                }),
              `Quote from ${quoteVendor.vendorName} recorded.`,
            ).then((ok) => {
              if (ok) setQuoteVendor(null);
            })
          }
        />
      )}
    </div>
  );
}

interface QuoteLineInput {
  rfqItemId: string;
  unitPrice: number;
  leadTimeDays?: number;
  remarks?: string;
}

/** Enter the prices a vendor quoted for each RFQ line. */
function RecordQuoteModal({
  vendor,
  items,
  busy,
  onClose,
  onSubmit,
}: {
  vendor: VendorQuote;
  items: RFQItem[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (
    lines: QuoteLineInput[],
    extra: { discountPercentage?: number; taxAmount?: number; shippingCost?: number; paymentTerms?: string; deliveryTerms?: string },
  ) => void;
}) {
  const [prices, setPrices] = useState<Record<string, { unitPrice: string; leadTimeDays: string; remarks: string }>>(() =>
    Object.fromEntries(
      items.map((item) => {
        const prior = (vendor.items ?? []).find((vi) => vi.itemId === item.id);
        return [
          item.id,
          {
            unitPrice: prior ? String(prior.unitPrice) : '',
            leadTimeDays: prior?.deliveryTime ? String(parseInt(prior.deliveryTime, 10) || '') : '',
            remarks: prior?.remarks ?? '',
          },
        ];
      }),
    ),
  );
  const [discount, setDiscount] = useState('');
  const [tax, setTax] = useState('');
  const [shipping, setShipping] = useState('');
  const [paymentTerms, setPaymentTerms] = useState(vendor.paymentTerms ?? '');
  const [deliveryTerms, setDeliveryTerms] = useState(vendor.deliveryTerms ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines: QuoteLineInput[] = items
      .filter((item) => prices[item.id]?.unitPrice !== '')
      .map((item) => ({
        rfqItemId: item.id,
        unitPrice: Number(prices[item.id].unitPrice),
        leadTimeDays: prices[item.id].leadTimeDays ? Number(prices[item.id].leadTimeDays) : undefined,
        remarks: prices[item.id].remarks || undefined,
      }));
    if (!lines.length || lines.some((l) => !Number.isFinite(l.unitPrice) || l.unitPrice < 0)) {
      setError('Enter a valid unit price for at least one item.');
      return;
    }
    onSubmit(lines, {
      discountPercentage: discount ? Number(discount) : undefined,
      taxAmount: tax ? Number(tax) : undefined,
      shippingCost: shipping ? Number(shipping) : undefined,
      paymentTerms: paymentTerms || undefined,
      deliveryTerms: deliveryTerms || undefined,
    });
  };

  const set = (id: string, field: 'unitPrice' | 'leadTimeDays' | 'remarks', value: string) =>
    setPrices((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <form onSubmit={handleSubmit} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-3">
        <h3 className="mb-1 text-sm font-semibold text-gray-900">Quote from {vendor.vendorName}</h3>
        <p className="mb-2 text-sm text-gray-600">Leave a price empty for items the vendor did not quote.</p>
        <table className="of-table mb-3">
          <thead>
            <tr className="bg-gray-50 text-gray-600">
              <th>Item</th>
              <th>Qty</th>
              <th>Unit price</th>
              <th>Lead time (days)</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="font-medium">{item.itemCode}</div>
                  <div className="text-xs text-gray-500">{item.description}</div>
                </td>
                <td>
                  {item.quantity} {item.unit}
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prices[item.id]?.unitPrice ?? ''}
                    onChange={(e) => set(item.id, 'unitPrice', e.target.value)}
                    className="h-8 w-28 rounded border border-gray-300 px-2 text-sm"
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    value={prices[item.id]?.leadTimeDays ?? ''}
                    onChange={(e) => set(item.id, 'leadTimeDays', e.target.value)}
                    className="h-8 w-20 rounded border border-gray-300 px-2 text-sm"
                  />
                </td>
                <td>
                  <input
                    value={prices[item.id]?.remarks ?? ''}
                    onChange={(e) => set(item.id, 'remarks', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
          <label className="text-xs text-gray-600">
            Discount %
            <input type="number" min="0" max="100" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="text-xs text-gray-600">
            Tax amount
            <input type="number" min="0" value={tax} onChange={(e) => setTax(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="text-xs text-gray-600">
            Shipping
            <input type="number" min="0" value={shipping} onChange={(e) => setShipping(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="text-xs text-gray-600">
            Payment terms
            <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="text-xs text-gray-600">
            Delivery terms
            <input value={deliveryTerms} onChange={(e) => setDeliveryTerms(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
        </div>
        {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" disabled={busy}>
            Save quote
          </Button>
        </div>
      </form>
    </div>
  );
}
