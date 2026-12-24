'use client';

import { DataGrid } from '@/components/data-grid';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { useState, use, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { vendorService } from '@/services/VendorService';
import {
  ArrowLeft,
  Building2,
  Star,
  Phone,
  Mail,
  Download,
  Edit,
  Ban,
  CheckCircle,
  XCircle,
  Clock,
  Package,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Award,
  User,
  Briefcase,
  Calendar,
  FileCheck,
  Activity,
  Shield,
  Send,
  ExternalLink,
  PauseCircle,
  Banknote,
  Building,
  BadgeCheck,
  Factory,
  Truck,
  Target,
  Timer,
  Hash,
  Eye,
} from 'lucide-react';
import { compactMoney, currencySign } from '@/lib/currency';

interface ContactPerson {
  id: string;
  name: string;
  designation: string;
  mobile: string;
  email: string;
  department: string;
  isPrimary: boolean;
}

interface BankDetails {
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
  accountType: string;
}

interface Address {
  type: 'registered' | 'factory' | 'warehouse' | 'office';
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

interface Document {
  id: string;
  name: string;
  type: string;
  uploadDate: string;
  size: string;
  url: string;
}

interface PurchaseOrder {
  id: string;
  poNumber: string;
  date: string;
  amount: number;
  status: string;
  items: number;
  deliveryDate: string;
}

interface Payment {
  id: string;
  invoiceNumber: string;
  date: string;
  amount: number;
  status: 'pending' | 'processing' | 'paid' | 'overdue' | 'in approval' | 'cancelled' | 'debit note';
  balance: number;
  dueDate: string;
  paidDate?: string;
  /** Posted and still owed: a payment can be made against it. */
  payable: boolean;
}

interface QualityIssue {
  id: string;
  date: string;
  poNumber: string;
  issueType: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  rejectedQty: number;
  rejectedValue: number;
}

interface PerformanceMetrics {
  onTimeDelivery: {
    current: number;
    trend: 'up' | 'down' | 'stable';
    monthlyData: { month: string; percentage: number }[];
  };
  qualityAcceptance: {
    accepted: number;
    rejected: number;
    percentage: number;
    trend: 'up' | 'down' | 'stable';
  };
  averageDelay: {
    days: number;
    trend: 'up' | 'down' | 'stable';
  };
  priceCompetitiveness: {
    score: number;
    rank: string;
  };
  responsiveness: {
    rating: number;
    avgResponseTime: string;
  };
  overallGrade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D';
  vendorScore: number;
  rejectionAnalysis: {
    reason: string;
    count: number;
    percentage: number;
  }[];
}

interface Vendor {
  id: string;
  vendorCode: string;
  legalName: string;
  tradeName: string;
  gstNumber: string;
  panNumber: string;
  cinNumber: string;
  msmeRegistration: string;
  rating: number;
  status: string;
  contactPersons: ContactPerson[];
  addresses: Address[];
  bankDetails: BankDetails;
  paymentTerms: {
    netDays: number;
    discountTerms: string;
    paymentMethod: string;
  };
  categories: string[];
  specificMaterials: string[];
  certifications: {
    iso9001: boolean;
    iso14001: boolean;
    ohsas18001: boolean;
    other: string[];
  };
  documents: Document[];
  totalPOs: number;
  totalSpendYTD: number;
  registeredDate: string;
  lastOrderDate: string;
  notes: string;
  performanceMetrics: PerformanceMetrics;
  purchaseOrders: PurchaseOrder[];
  payments: Payment[];
  qualityIssues: QualityIssue[];
  riskIndicators: {
    paymentDisputes: number;
    qualityIssues: number;
    deliveryDelays: number;
  };
}

// Empty vendor shell; hydrated from the backend on mount. Enum fields use
// valid defaults so config lookups never crash before data loads.
const emptyVendor: Vendor = {
  id: '',
  vendorCode: '',
  legalName: '',
  tradeName: '',
  gstNumber: '',
  panNumber: '',
  cinNumber: '',
  msmeRegistration: '',
  rating: 0,
  status: 'active',
  contactPersons: [],
  addresses: [],
  bankDetails: {
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    branch: '',
    accountType: '',
  },
  paymentTerms: {
    netDays: 0,
    discountTerms: '',
    paymentMethod: '',
  },
  categories: [],
  specificMaterials: [],
  certifications: {
    iso9001: false,
    iso14001: false,
    ohsas18001: false,
    other: [],
  },
  documents: [],
  totalPOs: 0,
  totalSpendYTD: 0,
  registeredDate: '',
  lastOrderDate: '',
  notes: '',
  performanceMetrics: {
    onTimeDelivery: {
      current: 0,
      trend: 'stable',
      monthlyData: [],
    },
    qualityAcceptance: {
      accepted: 0,
      rejected: 0,
      percentage: 0,
      trend: 'stable',
    },
    averageDelay: {
      days: 0,
      trend: 'stable',
    },
    priceCompetitiveness: {
      score: 0,
      rank: '',
    },
    responsiveness: {
      rating: 0,
      avgResponseTime: '',
    },
    overallGrade: 'A',
    vendorScore: 0,
    rejectionAnalysis: [],
  },
  purchaseOrders: [],
  payments: [],
  qualityIssues: [],
  riskIndicators: {
    paymentDisputes: 0,
    qualityIssues: 0,
    deliveryDelays: 0,
  },
};

/** Certifications come as { iso9001, ... } flags or as a list of names. */
function toCertifications(value: unknown, raw: Record<string, unknown>): Vendor['certifications'] {
  if (Array.isArray(value)) {
    const names = value.map((c) => (typeof c === 'string' ? c : String((c as { name?: string })?.name ?? ''))).filter(Boolean);
    const has = (re: RegExp) => names.some((n) => re.test(n));
    return {
      iso9001: has(/9001/) || raw.isISO9001Certified === true,
      iso14001: has(/14001/) || raw.isISO14001Certified === true,
      ohsas18001: has(/18001|45001/),
      other: names.filter((n) => !/9001|14001|18001|45001/.test(n)),
    };
  }
  const c = (value ?? {}) as Partial<Vendor['certifications']>;
  return {
    iso9001: !!c.iso9001 || raw.isISO9001Certified === true,
    iso14001: !!c.iso14001 || raw.isISO14001Certified === true,
    ohsas18001: !!c.ohsas18001,
    other: Array.isArray(c.other) ? c.other : [],
  };
}

/** Uploaded documents and document requests, as the vendor record keeps them. */
function toDocuments(value: unknown): Document[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((d: Record<string, any>, i: number): Document[] => {
    if (d?.type === 'document_request') {
      const names: string[] = Array.isArray(d.documents) && (d.documents ?? []).length ? d.documents : ['Documents'];
      return names.map((name, j) => ({
        id: `req-${i}-${j}`,
        name: String(name),
        type: 'Requested',
        uploadDate: String(d.requestedAt ?? '').slice(0, 10),
        size: d.dueDate ? `Due ${String(d.dueDate).slice(0, 10)}` : '',
        url: '',
      }));
    }
    return [{
      id: String(d?.id ?? `doc-${i}`),
      name: String(d?.name ?? d?.fileName ?? 'Document'),
      type: String(d?.type ?? ''),
      uploadDate: String(d?.uploadDate ?? d?.uploadedAt ?? '').slice(0, 10),
      size: String(d?.size ?? ''),
      url: String(d?.url ?? d?.fileUrl ?? ''),
    }];
  });
}

export default function VendorViewPage({ params }: { params: Promise<{ id: string }> }) {
  // The document decides the sign; a new one follows the company.
  const [docCurrency, setDocCurrency] = useState<string>();
  const { id } = use(params);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'overview' | 'performance' | 'transactions'>('overview');
  const [vendor, setVendor] = useState<Vendor>(emptyVendor);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // ?tab=transactions (the vendor list's Orders link) opens that tab.
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'overview' || tab === 'performance' || tab === 'transactions') setActiveTab(tab);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      setNotFound(false);
      try {
        const raw = (await vendorService.getVendorById(id)) as any;
        setDocCurrency((raw as { currency?: string } | null)?.currency);
        if (cancelled) return;
        if (!raw || (raw.id == null && raw.legalName == null && raw.vendorCode == null)) {
          setNotFound(true);
          return;
        }
        {
          setVendor((prev) => ({
            ...prev,
            id: raw.id ?? prev.id,
            vendorCode: raw.vendorCode ?? prev.vendorCode,
            legalName: raw.legalName ?? prev.legalName,
            tradeName: raw.tradeName ?? prev.tradeName,
            gstNumber: raw.gstNumber ?? prev.gstNumber,
            panNumber: raw.panNumber ?? prev.panNumber,
            cinNumber: raw.cinNumber ?? prev.cinNumber,
            msmeRegistration: raw.msmeRegistration ?? prev.msmeRegistration,
            rating: raw.rating != null ? Number(raw.rating) : prev.rating,
            status: (raw.status as Vendor['status']) ?? prev.status,
            contactPersons: raw.contactPersons ?? prev.contactPersons,
            addresses: raw.addresses ?? prev.addresses,
            bankDetails: raw.bankDetails ?? prev.bankDetails,
            paymentTerms: raw.paymentTerms ?? prev.paymentTerms,
            categories: raw.categories ?? prev.categories,
            specificMaterials: raw.specificMaterials ?? prev.specificMaterials,
            certifications: toCertifications(raw.certifications, raw),
            documents: toDocuments(raw.documents),
            totalPOs: raw.totalPOs != null ? Number(raw.totalPOs) : prev.totalPOs,
            totalSpendYTD: raw.totalSpendYTD != null ? Number(raw.totalSpendYTD) : prev.totalSpendYTD,
            registeredDate: raw.registeredDate ? String(raw.registeredDate).slice(0, 10) : prev.registeredDate,
            lastOrderDate: raw.lastOrderDate ? String(raw.lastOrderDate).slice(0, 10) : prev.lastOrderDate,
            notes: raw.notes ?? prev.notes,
          }));
        }
        // Orders and supplier invoices carry this vendor's id (one vendor master).
        const [orders, invoices] = await Promise.all([
          vendorService.getVendorPurchaseOrders(id).catch(() => []),
          vendorService.getVendorInvoices(id).catch(() => []),
        ]);
        if (cancelled) return;
        const today = new Date().toISOString().slice(0, 10);
        setVendor((prev) => ({
          ...prev,
          purchaseOrders: orders.map((po) => ({
            id: po.id,
            poNumber: po.poNumber,
            date: String(po.poDate ?? po.orderDate ?? '').slice(0, 10),
            amount: Number(po.totalAmount ?? po.grandTotal ?? 0),
            status: String(po.status ?? '').toLowerCase().replace(/\s+/g, '_'),
            items: po.itemCount ?? (Array.isArray(po.items) ? (po.items ?? []).length : 0),
            deliveryDate: String(po.deliveryDate ?? po.expectedDeliveryDate ?? '').slice(0, 10),
          })),
          payments: invoices.map((inv) => {
            const balance = Number(inv.balanceAmount ?? 0);
            const due = String(inv.dueDate ?? '').slice(0, 10);
            const st = String(inv.status ?? '').toLowerCase();
            const posted = ['posted', 'partially paid', 'overdue', 'paid'].includes(st);
            // Only a posted invoice is owed: a draft or one still in approval
            // is not due yet, and a cancelled or rejected one never will be.
            const status: Payment['status'] =
              String(inv.invoiceType ?? '').toLowerCase() === 'debit note'
                ? 'debit note'
                : st === 'cancelled' || st === 'rejected'
                  ? 'cancelled'
                  : !posted
                    ? 'in approval'
                    : st === 'paid' || balance <= 0
                      ? 'paid'
                      : st.includes('partial')
                        ? 'processing'
                        : due && due < today
                          ? 'overdue'
                          : 'pending';
            return {
              id: inv.id,
              invoiceNumber: inv.vendorInvoiceNumber
                ? `${inv.internalInvoiceNumber ?? ''} (${inv.vendorInvoiceNumber})`
                : inv.internalInvoiceNumber ?? '',
              date: String(inv.invoiceDate ?? '').slice(0, 10),
              amount: Number(inv.totalAmount ?? 0),
              balance,
              status,
              payable: ['pending', 'processing', 'overdue'].includes(status) && balance > 0,
              dueDate: due,
              paidDate: inv.lastPaymentDate ? String(inv.lastPaymentDate).slice(0, 10) : undefined,
            };
          }),
        }));
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load vendor');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [id, reloadKey]);

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700 border-green-200',
    onboarded: 'bg-green-100 text-green-700 border-green-200',
    inactive: 'bg-gray-100 text-gray-700 border-gray-200',
    prospective: 'bg-blue-100 text-blue-700 border-blue-200',
    documentation_pending: 'bg-blue-100 text-blue-700 border-blue-200',
    blacklisted: 'bg-red-100 text-red-700 border-red-200',
    suspended: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    on_hold: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  };

  const statusIcons: Record<string, typeof CheckCircle> = {
    active: CheckCircle,
    onboarded: CheckCircle,
    inactive: XCircle,
    prospective: Clock,
    documentation_pending: Clock,
    blacklisted: Ban,
    suspended: PauseCircle,
    on_hold: PauseCircle,
  };

  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const changeStatus = async (status: 'active' | 'on_hold' | 'blacklisted', label: string) => {
    if (status === 'blacklisted' && !window.confirm(`Blacklist ${vendor.tradeName || vendor.legalName}? New orders to this vendor should stop.`)) {
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      const updated = (await vendorService.setVendorStatus(id, status)) as unknown as { status?: string };
      setVendor((prev) => ({ ...prev, status: updated?.status ?? status }));
      setActionMessage({ ok: true, text: `Vendor ${label}.` });
    } catch (err) {
      setActionMessage({ ok: false, text: err instanceof Error ? err.message : `Could not update the vendor` });
    } finally {
      setActionBusy(false);
    }
  };

  const poStatusColors: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-700',
    sent: 'bg-blue-100 text-blue-700',
    acknowledged: 'bg-cyan-100 text-cyan-700',
    in_progress: 'bg-purple-100 text-purple-700',
    delivered: 'bg-green-100 text-green-700',
    completed: 'bg-emerald-100 text-emerald-700',
    cancelled: 'bg-red-100 text-red-700',
  };

  const paymentStatusColors = {
    pending: 'bg-yellow-100 text-yellow-700',
    processing: 'bg-blue-100 text-blue-700',
    paid: 'bg-green-100 text-green-700',
    overdue: 'bg-red-100 text-red-700',
    'in approval': 'bg-gray-100 text-gray-700',
    cancelled: 'bg-gray-100 text-gray-500',
    'debit note': 'bg-purple-100 text-purple-700',
  };

  const severityColors = {
    low: 'bg-blue-100 text-blue-700',
    medium: 'bg-yellow-100 text-yellow-700',
    high: 'bg-orange-100 text-orange-700',
    critical: 'bg-red-100 text-red-700',
  };

  const issueStatusColors = {
    open: 'bg-red-100 text-red-700',
    investigating: 'bg-yellow-100 text-yellow-700',
    resolved: 'bg-green-100 text-green-700',
    closed: 'bg-gray-100 text-gray-700',
  };

  const gradeColors = {
    'A+': 'bg-green-600',
    A: 'bg-green-500',
    'B+': 'bg-blue-600',
    B: 'bg-blue-500',
    'C+': 'bg-yellow-600',
    C: 'bg-yellow-500',
    D: 'bg-red-500',
  };

  const StatusIcon = statusIcons[vendor.status] ?? Clock;

  const renderStars = (rating: number) => {
    return (
      <div className="flex items-center space-x-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`h-5 w-5 ${
              star <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
            }`}
          />
        ))}
      </div>
    );
  };

  const formatCurrency = (amount: number) => {
    if (amount >= 10000000) {
      return `${compactMoney(amount, docCurrency)}`;
    } else if (amount >= 100000) {
      return `${compactMoney(amount, docCurrency)}`;
    } else {
      return `${currencySign(docCurrency)}${amount.toLocaleString('en-IN')}`;
    }
  };

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    if (trend === 'up') return <TrendingUp className="h-4 w-4 text-green-600" />;
    if (trend === 'down') return <TrendingDown className="h-4 w-4 text-red-600" />;
    return <Activity className="h-4 w-4 text-gray-600" />;
  };

  const primaryContact = (vendor.contactPersons ?? []).find((c) => c.isPrimary) || vendor.contactPersons[0];
  const registeredAddress = (vendor.addresses ?? []).find((a) => a.type === 'registered') || vendor.addresses[0];

  return (
    <div className="w-full h-full px-3 py-2 overflow-auto">
      {isLoading && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading vendor...</div>
      )}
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
      {notFound && !isLoading && (
        <div className="mb-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-700">Vendor not found.</div>
      )}
      {!isLoading && !notFound && (
      <>
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/procurement/vendors')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Vendors</span>
        </button>

        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-3">
            <div>
              <div className="flex items-center space-x-3 mb-2">
                <h1 className="text-xl font-semibold text-gray-900">{vendor.tradeName}</h1>
                <span
                  className={`px-1.5 py-0.5 text-xs font-semibold rounded border flex items-center space-x-1 ${statusColors[vendor.status] ?? statusColors.inactive}`}
                >
                  <StatusIcon className="h-4 w-4" />
                  <span className="capitalize">{(vendor.status ?? '').replace(/_/g, ' ')}</span>
                </span>
              </div>
              <p className="text-gray-600 mb-2">{vendor.legalName}</p>
              <div className="flex items-center space-x-3 text-sm text-gray-500">
                <span className="flex items-center space-x-1">
                  <Hash className="h-4 w-4" />
                  <span>{vendor.vendorCode}</span>
                </span>
                <span>|</span>
                <div className="flex items-center space-x-2">
                  {renderStars(vendor.rating)}
                  <span className="font-semibold text-gray-900">{Number(vendor.rating ?? 0).toFixed(1)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <Button
              onClick={() => router.push(`/procurement/vendors/edit/${id}`)}
            >
              <Edit />
              <span>Edit</span>
            </Button>
            {primaryContact?.email ? (
              <a
                href={`mailto:${primaryContact.email}?subject=${encodeURIComponent(`${vendor.vendorCode} ${vendor.tradeName || vendor.legalName}`)}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                <Send />
                <span>Send Email</span>
              </a>
            ) : (
              <Button
                variant="outline"
                disabled
                title="No contact email on file"
                className="cursor-not-allowed"
              >
                <Send />
                <span>Send Email</span>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => router.push(`/procurement/purchase-orders/create?vendorId=${encodeURIComponent(id)}`)}
              disabled={vendor.status === 'blacklisted'}
              title={vendor.status === 'blacklisted' ? 'Blacklisted vendors cannot get new orders' : undefined}
            >
              <Package />
              <span>Create PO</span>
            </Button>
            {vendor.status === 'active' || vendor.status === 'onboarded' ? (
              <Button
                variant="outline"
                onClick={() => changeStatus('on_hold', 'put on hold')}
                disabled={actionBusy}
              >
                <PauseCircle />
                <span>Put On Hold</span>
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => changeStatus('active', 'activated')}
                disabled={actionBusy}
              >
                <CheckCircle />
                <span>Activate</span>
              </Button>
            )}
            {vendor.status !== 'blacklisted' && (
              <Button
                variant="outline"
                onClick={() => changeStatus('blacklisted', 'blacklisted')}
                disabled={actionBusy}
                className="text-red-700"
              >
                <Ban />
                <span>Blacklist</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {actionMessage && (
        <div
          className={`mb-2 rounded-lg border px-3 py-2 text-sm ${
            actionMessage.ok ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {actionMessage.text}
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Total POs</span>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">{vendor.totalPOs}</p>
          <p className="text-xs text-gray-600 mt-1">Last: {vendor.lastOrderDate}</p>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Total Spend (YTD)</span>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">{formatCurrency(vendor.totalSpendYTD)}</p>
          <p className="text-xs text-gray-600 mt-1">Financial Year 2025-26</p>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">On-Time Delivery</span>
            <Truck className="h-4 w-4 text-gray-400" />
          </div>
          <div className="flex items-center space-x-2">
            <p className="text-xl font-semibold text-gray-900">
              {vendor.performanceMetrics.onTimeDelivery.current}%
            </p>
            {getTrendIcon(vendor.performanceMetrics.onTimeDelivery.trend)}
          </div>
          <p className="text-xs text-gray-600 mt-1">Last 6 months average</p>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Quality Rating</span>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
          <div className="flex items-center space-x-2">
            <p className="text-xl font-semibold text-gray-900">
              {vendor.performanceMetrics.qualityAcceptance.percentage}%
            </p>
            {getTrendIcon(vendor.performanceMetrics.qualityAcceptance.trend)}
          </div>
          <p className="text-xs text-gray-600 mt-1">Acceptance rate</p>
        </div>
      </div>

      {/* Risk Indicators */}
      {(vendor.riskIndicators.paymentDisputes > 0 ||
        vendor.riskIndicators.qualityIssues > 3 ||
        vendor.riskIndicators.deliveryDelays > 5) && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-2">
          <div className="flex items-start space-x-3">
            <AlertTriangle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-red-900 mb-2">Risk Indicators</h3>
              <div className="grid grid-cols-3 gap-2 text-sm">
                {vendor.riskIndicators.paymentDisputes > 0 && (
                  <div className="flex items-center space-x-2">
                    <Banknote className="h-4 w-4 text-red-600" />
                    <span className="text-red-700">
                      {vendor.riskIndicators.paymentDisputes} Payment Disputes
                    </span>
                  </div>
                )}
                {vendor.riskIndicators.qualityIssues > 0 && (
                  <div className="flex items-center space-x-2">
                    <Shield className="h-4 w-4 text-red-600" />
                    <span className="text-red-700">{vendor.riskIndicators.qualityIssues} Quality Issues</span>
                  </div>
                )}
                {vendor.riskIndicators.deliveryDelays > 0 && (
                  <div className="flex items-center space-x-2">
                    <Clock className="h-4 w-4 text-red-600" />
                    <span className="text-red-700">{vendor.riskIndicators.deliveryDelays} Delivery Delays</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-2">
        <div className="flex space-x-3">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'overview'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab('performance')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'performance'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Performance Metrics
          </button>
          <button
            onClick={() => setActiveTab('transactions')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'transactions'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Transaction History
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-2">
          {/* Company Details */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Company Details</span>
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              <div>
                <p className="text-sm text-gray-500 mb-1">Legal Name</p>
                <p className="font-medium text-gray-900">{vendor.legalName}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Trade Name</p>
                <p className="font-medium text-gray-900">{vendor.tradeName}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Vendor Code</p>
                <p className="font-medium text-gray-900">{vendor.vendorCode}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">GST Number</p>
                <p className="font-medium text-gray-900 font-mono">{vendor.gstNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">PAN Number</p>
                <p className="font-medium text-gray-900 font-mono">{vendor.panNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">CIN Number</p>
                <p className="font-medium text-gray-900 font-mono">{vendor.cinNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">MSME Registration</p>
                <p className="font-medium text-gray-900 font-mono">{vendor.msmeRegistration}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Registered Date</p>
                <p className="font-medium text-gray-900">{vendor.registeredDate}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Status</p>
                <span
                  className={`inline-flex px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[vendor.status]}`}
                >
                  {(vendor.status ?? '').replace('_', ' ').toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* Contact Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Contact Information</span>
            </h3>
            <div className="space-y-2">
              {(vendor.addresses ?? []).map((address, index) => (
                <div key={index} className="border-b border-gray-100 pb-3 last:border-b-0 last:pb-0">
                  <div className="flex items-center space-x-2 mb-2">
                    {address.type === 'registered' && <Building className="h-4 w-4 text-blue-600" />}
                    {address.type === 'factory' && <Factory className="h-4 w-4 text-purple-600" />}
                    {address.type === 'warehouse' && <Package className="h-4 w-4 text-green-600" />}
                    {address.type === 'office' && <Building2 className="h-4 w-4 text-orange-600" />}
                    <span className="font-semibold text-gray-900 capitalize">{address.type} Address</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                    <div className="col-span-2">
                      <p className="text-gray-500 text-xs mb-0.5">Address</p>
                      <p className="text-gray-900">
                        {address.addressLine1}
                        {address.addressLine2 && `, ${address.addressLine2}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-0.5">City</p>
                      <p className="text-gray-900">{address.city}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-0.5">State</p>
                      <p className="text-gray-900">{address.state}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-0.5">PIN Code</p>
                      <p className="text-gray-900 font-mono">{address.pinCode}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-0.5">Country</p>
                      <p className="text-gray-900">{address.country}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Primary Contact Person */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Contact Persons</span>
            </h3>
            <div className="space-y-2">
              {(vendor.contactPersons ?? []).map((contact) => (
                <div
                  key={contact.id}
                  className={`p-3 rounded-lg border ${
                    contact.isPrimary
                      ? 'bg-blue-50 border-blue-200'
                      : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-3">
                      <div className="flex-shrink-0 text-gray-400">
                        <User className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <p className="font-semibold text-gray-900">{contact.name}</p>
                          {contact.isPrimary && (
                            <span className="px-1.5 py-0.5 text-xs font-semibold bg-blue-600 text-white rounded">
                              Primary
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600">{contact.designation}</p>
                        <div className="flex items-center space-x-3 mt-2 text-sm">
                          <div className="flex items-center space-x-1 text-gray-600">
                            <Phone className="h-3.5 w-3.5" />
                            <span>{contact.mobile}</span>
                          </div>
                          <div className="flex items-center space-x-1 text-gray-600">
                            <Mail className="h-3.5 w-3.5" />
                            <span>{contact.email}</span>
                          </div>
                          <div className="flex items-center space-x-1 text-gray-600">
                            <Briefcase className="h-3.5 w-3.5" />
                            <span>{contact.department}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Banking Details */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Banking Details</span>
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              <div>
                <p className="text-sm text-gray-500 mb-1">Bank Name</p>
                <p className="font-medium text-gray-900">{vendor.bankDetails.bankName}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Account Number</p>
                <p className="font-medium text-gray-900 font-mono">{vendor.bankDetails.accountNumber}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">IFSC Code</p>
                <p className="font-medium text-gray-900 font-mono">{vendor.bankDetails.ifscCode}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Branch</p>
                <p className="font-medium text-gray-900">{vendor.bankDetails.branch}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Account Type</p>
                <p className="font-medium text-gray-900">{vendor.bankDetails.accountType}</p>
              </div>
            </div>
          </div>

          {/* Payment Terms */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Payment Terms</span>
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-sm text-gray-500 mb-1">Credit Period</p>
                <p className="font-medium text-gray-900">{vendor.paymentTerms.netDays} Days (Net {vendor.paymentTerms.netDays})</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Discount Terms</p>
                <p className="font-medium text-gray-900">{vendor.paymentTerms.discountTerms}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Payment Method</p>
                <p className="font-medium text-gray-900">{vendor.paymentTerms.paymentMethod}</p>
              </div>
            </div>
          </div>

          {/* Categories & Materials */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Categories & Materials Supplied</span>
            </h3>
            <div className="space-y-2">
              <div>
                <p className="text-sm text-gray-500 mb-2">Categories</p>
                <div className="flex flex-wrap gap-2">
                  {(vendor.categories ?? []).map((category, index) => (
                    <span
                      key={index}
                      className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium"
                    >
                      {category}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-2">Specific Materials</p>
                <div className="flex flex-wrap gap-2">
                  {(vendor.specificMaterials ?? []).map((material, index) => (
                    <span
                      key={index}
                      className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs font-medium"
                    >
                      {material}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Certifications */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <BadgeCheck className="h-4 w-4 text-blue-600" />
              <span>Certifications</span>
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div
                className={`p-3 rounded-lg border ${
                  vendor.certifications.iso9001
                    ? 'bg-green-50 border-green-200'
                    : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex items-center space-x-2">
                  {vendor.certifications.iso9001 ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-gray-400" />
                  )}
                  <span className={vendor.certifications.iso9001 ? 'text-green-900 font-medium' : 'text-gray-500'}>
                    ISO 9001
                  </span>
                </div>
              </div>
              <div
                className={`p-3 rounded-lg border ${
                  vendor.certifications.iso14001
                    ? 'bg-green-50 border-green-200'
                    : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex items-center space-x-2">
                  {vendor.certifications.iso14001 ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-gray-400" />
                  )}
                  <span className={vendor.certifications.iso14001 ? 'text-green-900 font-medium' : 'text-gray-500'}>
                    ISO 14001
                  </span>
                </div>
              </div>
              <div
                className={`p-3 rounded-lg border ${
                  vendor.certifications.ohsas18001
                    ? 'bg-green-50 border-green-200'
                    : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex items-center space-x-2">
                  {vendor.certifications.ohsas18001 ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-gray-400" />
                  )}
                  <span className={vendor.certifications.ohsas18001 ? 'text-green-900 font-medium' : 'text-gray-500'}>
                    OHSAS 18001
                  </span>
                </div>
              </div>
              {(vendor.certifications.other ?? []).map((cert, index) => (
                <div key={index} className="p-3 rounded-lg border bg-blue-50 border-blue-200">
                  <div className="flex items-center space-x-2">
                    <Award className="h-4 w-4 text-blue-600" />
                    <span className="text-blue-900 font-medium">{cert}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Documents */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Documents</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {(vendor.documents ?? []).map((doc) => (
                <div key={doc.id} className="p-3 border border-gray-200 rounded-lg hover:bg-gray-50">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center space-x-2">
                      <FileCheck className="h-4 w-4 text-blue-600" />
                      <div>
                        <p className="font-medium text-gray-900 text-sm">{doc.name}</p>
                        <p className="text-xs text-gray-500">{doc.type}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500 mt-2">
                    <span>{doc.uploadDate}</span>
                    <span>{doc.size}</span>
                  </div>
                  {doc.url ? (
                    <div className="flex items-center space-x-2 mt-3">
                      <a
                        href={doc.url}
                        download
                        className={cn(buttonVariants({ size: 'sm' }), 'flex-1')}
                      >
                        <Download />
                        <span>Download</span>
                      </a>
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in a new tab"
                        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                      >
                        <ExternalLink />
                      </a>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-gray-500">Requested from the vendor; no file uploaded yet.</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
          {vendor.notes && (
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                <span>Notes & Remarks</span>
              </h3>
              <p className="text-gray-700">{vendor.notes}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'performance' && (
        <div className="space-y-2">
          {/* Overall Score Card */}
          <div className="rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold mb-2">Overall Vendor Score</h3>
                <div className="flex items-center space-x-3">
                  <div className="text-xl font-semibold">{vendor.performanceMetrics.vendorScore}</div>
                  <div>
                    <div
                      className={`text-xl font-semibold px-3 py-2 rounded-lg ${
                        gradeColors[vendor.performanceMetrics.overallGrade]
                      }`}
                    >
                      {vendor.performanceMetrics.overallGrade}
                    </div>
                    <p className="text-sm text-gray-600 mt-1">Grade</p>
                  </div>
                </div>
              </div>
              <Award className="h-5 w-5 text-gray-600 opacity-50" />
            </div>
          </div>

          {/* Key Performance Indicators */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {/* On-Time Delivery */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-gray-900">On-Time Delivery</h4>
                <Truck className="h-4 w-4 text-blue-600" />
              </div>
              <div className="flex items-center space-x-2 mb-2">
                <p className="text-xl font-semibold text-gray-900">
                  {vendor.performanceMetrics.onTimeDelivery.current}%
                </p>
                {getTrendIcon(vendor.performanceMetrics.onTimeDelivery.trend)}
              </div>
              <div className="h-2 bg-gray-200 rounded-full mb-2">
                <div
                  className="h-2 bg-blue-600 rounded-full"
                  style={{ width: `${vendor.performanceMetrics.onTimeDelivery.current}%` }}
                ></div>
              </div>
              <p className="text-xs text-gray-500">Last 6 months average</p>
            </div>

            {/* Quality Acceptance */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-gray-900">Quality Acceptance</h4>
                <Shield className="h-4 w-4 text-green-600" />
              </div>
              <div className="flex items-center space-x-2 mb-2">
                <p className="text-xl font-semibold text-gray-900">
                  {vendor.performanceMetrics.qualityAcceptance.percentage}%
                </p>
                {getTrendIcon(vendor.performanceMetrics.qualityAcceptance.trend)}
              </div>
              <div className="h-2 bg-gray-200 rounded-full mb-2">
                <div
                  className="h-2 bg-green-600 rounded-full"
                  style={{ width: `${vendor.performanceMetrics.qualityAcceptance.percentage}%` }}
                ></div>
              </div>
              <p className="text-xs text-gray-500">
                {vendor.performanceMetrics.qualityAcceptance.accepted} accepted /{' '}
                {vendor.performanceMetrics.qualityAcceptance.rejected} rejected
              </p>
            </div>

            {/* Average Delay */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-gray-900">Average Delivery Delay</h4>
                <Timer className="h-4 w-4 text-orange-600" />
              </div>
              <div className="flex items-center space-x-2 mb-2">
                <p className="text-xl font-semibold text-gray-900">
                  {vendor.performanceMetrics.averageDelay.days}
                </p>
                <span className="text-gray-600">days</span>
                {getTrendIcon(vendor.performanceMetrics.averageDelay.trend)}
              </div>
              <p className="text-xs text-gray-500">When delivery is delayed</p>
            </div>

            {/* Price Competitiveness */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-gray-900">Price Competitiveness</h4>
                <Target className="h-4 w-4 text-purple-600" />
              </div>
              <div className="flex items-center space-x-2 mb-2">
                <p className="text-xl font-semibold text-gray-900">
                  {vendor.performanceMetrics.priceCompetitiveness.score}/10
                </p>
              </div>
              <div className="h-2 bg-gray-200 rounded-full mb-2">
                <div
                  className="h-2 bg-purple-600 rounded-full"
                  style={{ width: `${vendor.performanceMetrics.priceCompetitiveness.score * 10}%` }}
                ></div>
              </div>
              <p className="text-xs text-gray-500">{vendor.performanceMetrics.priceCompetitiveness.rank}</p>
            </div>

            {/* Responsiveness */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-gray-900">Responsiveness</h4>
                <Activity className="h-4 w-4 text-cyan-600" />
              </div>
              <div className="flex items-center space-x-2 mb-2">
                <p className="text-xl font-semibold text-gray-900">
                  {vendor.performanceMetrics.responsiveness.rating}/5
                </p>
                <div className="flex">{renderStars(vendor.performanceMetrics.responsiveness.rating)}</div>
              </div>
              <p className="text-xs text-gray-500">
                Avg response: {vendor.performanceMetrics.responsiveness.avgResponseTime}
              </p>
            </div>
          </div>

          {/* Monthly Performance Trend */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>On-Time Delivery Trend (Last 7 Months)</span>
            </h3>
            <div className="h-64">
              <div className="flex items-end justify-between h-full space-x-2">
                {(vendor.performanceMetrics.onTimeDelivery.monthlyData ?? []).map((data, index) => (
                  <div key={index} className="flex-1 flex flex-col items-center">
                    <div className="flex-1 flex items-end w-full">
                      <div
                        className="w-full bg-primary-600 rounded-t-lg relative group"
                        style={{ height: `${data.percentage}%` }}
                      >
                        <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white px-2 py-1 rounded text-xs font-semibold opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                          {data.percentage}%
                        </div>
                      </div>
                    </div>
                    <p className="text-sm font-medium text-gray-600 mt-2">{data.month}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Rejection Analysis */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Rejection Analysis by Reason</span>
            </h3>
            <div className="space-y-2">
              {(vendor.performanceMetrics.rejectionAnalysis ?? []).map((item, index) => (
                <div key={index}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-gray-700">{item.reason}</span>
                    <div className="flex items-center space-x-2">
                      <span className="text-sm text-gray-500">{item.count} rejections</span>
                      <span className="text-sm font-semibold text-gray-900">{item.percentage}%</span>
                    </div>
                  </div>
                  <div className="h-2 bg-gray-200 rounded-full">
                    <div
                      className="h-2 bg-red-500 rounded-full"
                      style={{ width: `${item.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'transactions' && (
        <div className="space-y-2">
          {/* Purchase Orders */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Purchase Orders</span>
            </h3>
            <div className="overflow-x-auto">
              <DataGrid>
                <thead>
                  <tr>
                    <th>PO Number</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Items</th>
                    <th>Delivery Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(vendor.purchaseOrders ?? []).map((po) => (
                    <tr key={po.id}>
                      <td className="font-medium text-gray-900">{po.poNumber}</td>
                      <td className="text-gray-600">{po.date}</td>
                      <td className="font-semibold text-green-700">{formatCurrency(po.amount)}</td>
                      <td className="text-gray-600">{po.items} items</td>
                      <td className="text-gray-600">{po.deliveryDate}</td>
                      <td>
                        <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${poStatusColors[po.status] ?? 'bg-gray-100 text-gray-700'}`}>
                          {(po.status ?? '').replace(/_/g, ' ').toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <button
                          onClick={() => router.push(`/procurement/purchase-orders/view/${po.id}`)}
                          className="text-blue-600 hover:text-blue-800 font-medium flex items-center space-x-1"
                        >
                          <Eye className="h-4 w-4" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>

          {/* Payment History */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <span>Payment History</span>
            </h3>
            <div className="overflow-x-auto">
              <DataGrid>
                <thead>
                  <tr>
                    <th>
                      Invoice Number
                    </th>
                    <th>Invoice Date</th>
                    <th>Amount</th>
                    <th>Due Date</th>
                    <th>Paid Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(vendor.payments ?? []).map((payment) => (
                    <tr key={payment.id}>
                      <td className="font-medium text-gray-900">{payment.invoiceNumber}</td>
                      <td className="text-gray-600">{payment.date}</td>
                      <td className="font-semibold text-green-700">{formatCurrency(payment.amount)}</td>
                      <td className="text-gray-600">{payment.dueDate}</td>
                      <td className="text-gray-600">
                        {payment.paidDate || <span className="text-gray-400">-</span>}
                      </td>
                      <td>
                        <span
                          className={`px-1.5 py-0.5 text-xs font-semibold rounded ${
                            paymentStatusColors[payment.status]
                          }`}
                        >
                          {(payment.status ?? '').toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-3 font-medium">
                          <button
                            onClick={() => router.push(`/procurement/bills/${payment.id}`)}
                            className="text-blue-600 hover:text-blue-800"
                          >
                            View
                          </button>
                          {payment.balance > 0 && payment.payable && (
                            <button
                              onClick={() =>
                                router.push(
                                  `/finance/payments/add?type=made&vendorId=${encodeURIComponent(id)}&invoiceId=${encodeURIComponent(payment.id)}`,
                                )
                              }
                              className="text-green-700 hover:text-green-900"
                            >
                              Pay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>

          {/* Quality Issues/Returns */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <span>Quality Issues & Returns</span>
            </h3>
            <div className="space-y-2">
              {(vendor.qualityIssues ?? []).map((issue) => (
                <div key={issue.id} className="border border-gray-200 rounded-lg p-3">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${severityColors[issue.severity]}`}>
                          {(issue.severity ?? '').toUpperCase()}
                        </span>
                        <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${issueStatusColors[issue.status]}`}>
                          {(issue.status ?? '').replace('_', ' ').toUpperCase()}
                        </span>
                      </div>
                      <h4 className="font-semibold text-gray-900 mb-1">{issue.issueType}</h4>
                      <p className="text-sm text-gray-600 mb-2">{issue.description}</p>
                      <div className="flex items-center space-x-3 text-sm text-gray-500">
                        <span className="flex items-center space-x-1">
                          <Calendar className="h-4 w-4" />
                          <span>{issue.date}</span>
                        </span>
                        <span>PO: {issue.poNumber}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-500 mb-1">Rejected Qty</p>
                      <p className="font-semibold text-gray-900">{(issue.rejectedQty ?? 0).toLocaleString()} units</p>
                      <p className="text-sm font-semibold text-red-600 mt-1">{formatCurrency(issue.rejectedValue)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
