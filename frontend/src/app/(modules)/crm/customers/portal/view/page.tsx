'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { dateText, dateTimeText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import { InvoiceService, InvoiceType, PAYMENT_METHODS, type Invoice as FinanceInvoice } from '@/services/invoice.service';
import apiClient from '@/lib/api-client';
import { toPortalInvoices, toPortalReceipts, toPortalStatement } from './_lib/portal-finance';
import Link from 'next/link';
import { Shell } from '@/components/sales/DialogShell';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { Package, FileText, Banknote, MessageSquare, Download, TrendingUp, LogOut, Search, Eye, ChevronRight, Clock, CheckCircle, AlertCircle, XCircle, Receipt, FileSpreadsheet, Printer } from 'lucide-react';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';
import { rowMatches } from '@/lib/row-search';

interface Order {
  id: string;
  orderNumber: string;
  date: string;
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  items: number;
  lines: { name: string; quantity: number; unit: string; total: number }[];
  total: number;
  currency?: string;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  amount: number;
  /** Still owed. */
  amountDue: number;
  status: 'paid' | 'pending' | 'overdue'; currency?: string;
}

interface Receipt {
  id: string;
  receiptNumber: string;
  invoiceNumber: string;
  date: string;
  amount: number;
  paymentMethod: string;
  transactionId: string;
}

interface StatementTransaction {
  id: string;
  date: string;
  type: 'invoice' | 'payment' | 'credit' | 'debit';
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  status: 'open' | 'in-progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  lastUpdate: string;
}

interface Document {
  id: string;
  name: string;
  type: string;
  size: string;
  uploadDate: string;
  category: string;
}

/** The five steps a customer sees, from the status of the sales order. */
function portalOrderStatus(status: unknown): Order['status'] {
  const s = String(status ?? '').toLowerCase();
  if (/cancel|reject/.test(s)) return 'cancelled';
  if (/deliver|complete|closed|invoiced/.test(s) && !/partial/.test(s)) return 'delivered';
  if (/ship|dispatch/.test(s)) return 'shipped';
  if (/draft|pending/.test(s)) return 'pending';
  return 'processing';
}

export default function CustomerPortalViewPage() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'orders' | 'invoices' | 'receipts' | 'statement' | 'support' | 'documents'>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal states
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showDocumentModal, setShowDocumentModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Empty seed used to initialise portal fields before the customer loads.
  const customerInfoSeed = {
    name: '',
    email: '',
    company: '',
    accountNumber: '',
    memberSince: '',
    accountValue: 0,
    creditLimit: 0,
    currentBalance: 0,
  };

  // ---- Live-loaded portal data ----
  const searchParams = useSearchParams();
  const portalCustomerId = searchParams?.get('customerId') || searchParams?.get('id') || '';

  const [customerInfo, setCustomerInfo] = useState(customerInfoSeed);
  const [loadedOrders, setLoadedOrders] = useState<Order[]>([]);
  // Orders are the customer's sales orders; support comes from tickets.
  // Invoices, receipts and the statement come from Finance: the customer's
  // id is the party id on their invoices and payments. Documents have no
  // portal store, so that panel stays empty.
  const [loadedInvoices, setLoadedInvoices] = useState<Invoice[]>([]);
  const [financeInvoices, setFinanceInvoices] = useState<Map<string, FinanceInvoice>>(new Map());
  const [loadedReceipts, setLoadedReceipts] = useState<Receipt[]>([]);
  const [statementTransactions, setStatementTransactions] = useState<StatementTransaction[]>([]);
  const [statementSummary, setStatementSummary] = useState<{ opening: number; closing: number; from: string; to: string } | null>(null);
  const [statementError, setStatementError] = useState<string | null>(null);
  const [financeReload, setFinanceReload] = useState(0);
  const [payment, setPayment] = useState<{ method: string; amount: string; reference: string; date: string }>({
    method: 'Bank Transfer',
    amount: '',
    reference: '',
    date: new Date().toISOString().slice(0, 10),
  });
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [loadedTickets, setLoadedTickets] = useState<SupportTicket[]>([]);
  const [loadedDocuments] = useState<Document[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statementFrom, setStatementFrom] = useState('');
  const [statementTo, setStatementTo] = useState('');
  const [statementRange, setStatementRange] = useState<{ from: string; to: string }>({ from: '', to: '' });
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [ticketDetail, setTicketDetail] = useState<any | null>(null);
  const [ticketError, setTicketError] = useState<string | null>(null);

  // Invoices and receipts for this customer, from Finance.
  useEffect(() => {
    if (!portalCustomerId) return;
    let cancelled = false;
    (async () => {
      const [invoices, payments] = await Promise.all([
        InvoiceService.getAllInvoices({ type: InvoiceType.SALES, customerId: portalCustomerId })
          .then((r) => r.data)
          .catch(() => [] as FinanceInvoice[]),
        apiClient
          .get<any[]>('/finance/payments', { params: { partyId: portalCustomerId, paymentType: 'Receipt' } })
          .then((r) => (Array.isArray(r.data) ? r.data : []))
          .catch(() => [] as any[]),
      ]);
      if (cancelled) return;
      setFinanceInvoices(new Map(invoices.map((i) => [i.id, i])));
      setLoadedInvoices(toPortalInvoices(invoices));
      setLoadedReceipts(toPortalReceipts(payments));
    })();
    return () => {
      cancelled = true;
    };
  }, [portalCustomerId, financeReload]);

  // Statement of account from the posted ledger, for the chosen period
  // (the server defaults to the current month).
  useEffect(() => {
    if (!portalCustomerId) return;
    let cancelled = false;
    setStatementError(null);
    InvoiceService.getStatement(portalCustomerId, {
      side: 'Customer',
      from: statementRange.from || undefined,
      to: statementRange.to || undefined,
    })
      .then((st) => {
        if (cancelled) return;
        setStatementTransactions(toPortalStatement(st));
        setStatementSummary({ opening: st.openingBalance, closing: st.closingBalance, from: st.from, to: st.to });
      })
      .catch((e) => {
        if (cancelled) return;
        setStatementTransactions([]);
        setStatementSummary(null);
        setStatementError(e instanceof Error ? e.message : 'Could not load the statement');
      });
    return () => {
      cancelled = true;
    };
  }, [portalCustomerId, statementRange, financeReload]);

  const openTicket = async (id: string) => {
    setTicketError(null);
    try {
      setTicketDetail(await crmService.tickets.getById(id));
    } catch (e) {
      setTicketError(e instanceof Error ? e.message : 'Could not load the ticket');
    }
  };
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!portalCustomerId) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // (a) primary entity
        const raw: any = await crmService.customers.getById(portalCustomerId);
        if (!cancelled && raw && typeof raw === 'object') {
          setCustomerInfo({
            name: raw.contactName ?? raw.customerName ?? customerInfoSeed.name,
            email: raw.generalEmail ?? raw.email ?? customerInfoSeed.email,
            company: raw.customerName ?? raw.legalName ?? customerInfoSeed.company,
            accountNumber: raw.customerNumber ?? raw.id ?? customerInfoSeed.accountNumber,
            memberSince: (raw.customerSince ?? raw.createdAt ?? customerInfoSeed.memberSince).toString().slice(0, 10),
            accountValue: Number(raw.lifetimeValue ?? customerInfoSeed.accountValue),
            creditLimit: Number(raw.creditLimit ?? customerInfoSeed.creditLimit),
            currentBalance: Number(raw.creditUsed ?? customerInfoSeed.currentBalance),
          });
        }

        // (b) related lists — sales orders, support from tickets.
        const [ordersRaw, ticketsRaw] = await Promise.all([
          apiClient
            .get<any>('/sales/orders', { params: { customerId: portalCustomerId } })
            .then((r) => (Array.isArray(r.data) ? r.data : r.data?.data ?? []))
            .catch(() => []),
          crmService.tickets.getAll({ customerId: portalCustomerId }).then((r: any) => (Array.isArray(r) ? r : r?.data ?? [])).catch(() => []),
        ]);

        if (!cancelled) {
          setLoadedOrders(
            (ordersRaw as any[]).map((o, i) => {
              const lines = (Array.isArray(o.items) ? o.items : []).map((l: any) => ({
                name: l.itemName || l.description || l.itemCode || 'Item',
                quantity: Number(l.quantity) || 0,
                unit: l.unit ?? '',
                total: Number(l.lineTotal) || 0,
              }));
              return {
                id: o.id ?? String(i),
                orderNumber: o.orderNumber ?? '',
                date: String(o.orderDate ?? o.createdAt ?? '').slice(0, 10),
                status: portalOrderStatus(o.status),
                items: lines.length,
                lines,
                total: Number(o.totalAmount ?? 0),
                currency: o.currency,
              };
            }),
          );
          setLoadedTickets(
            (ticketsRaw as any[]).map((t, i) => ({
              id: t.id ?? String(i),
              ticketNumber: t.ticketNumber ?? t.number ?? t.id ?? `TKT-${i + 1}`,
              subject: t.subject ?? t.title ?? '',
              status:
                ['open', 'in-progress', 'resolved', 'closed'].includes(t.status)
                  ? t.status
                  : 'open',
              priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
              createdAt: (t.createdAt ?? '').toString().slice(0, 10),
              lastUpdate: (t.updatedAt ?? t.createdAt ?? '').toString().slice(0, 10),
            })),
          );
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load portal data');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [portalCustomerId]);

  const shownOrders = loadedOrders.filter((o) => rowMatches(o, searchTerm));

  const getOrderStatusColor = (status: string) => {
    switch (status) {
      case 'delivered':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'shipped':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'processing':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'pending':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'cancelled':
        return 'bg-red-100 text-red-700 border-red-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getInvoiceStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-green-100 text-green-700';
      case 'pending':
        return 'bg-yellow-100 text-yellow-700';
      case 'overdue':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getTicketStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <AlertCircle className="w-4 h-4" />;
      case 'in-progress':
        return <Clock className="w-4 h-4" />;
      case 'resolved':
        return <CheckCircle className="w-4 h-4" />;
      case 'closed':
        return <XCircle className="w-4 h-4" />;
      default:
        return <AlertCircle className="w-4 h-4" />;
    }
  };

  const getTicketStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'bg-blue-100 text-blue-700';
      case 'in-progress':
        return 'bg-yellow-100 text-yellow-700';
      case 'resolved':
        return 'bg-green-100 text-green-700';
      case 'closed':
        return 'bg-gray-100 text-gray-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'bg-red-100 text-red-700';
      case 'medium':
        return 'bg-yellow-100 text-yellow-700';
      case 'low':
        return 'bg-green-100 text-green-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  // Handler functions
  const handleViewOrder = (order: Order) => {
    setSelectedOrder(order);
    setShowOrderModal(true);
  };

  const handleViewInvoice = (invoice: Invoice) => {
    setSelectedInvoice(invoice);
    setShowInvoiceModal(true);
  };

  const handleViewReceipt = (receipt: Receipt) => {
    setSelectedReceipt(receipt);
    setShowReceiptModal(true);
  };

  const handleViewDocument = (document: Document) => {
    setSelectedDocument(document);
    setShowDocumentModal(true);
  };

  const handlePayInvoice = (invoice: Invoice) => {
    setSelectedInvoice(invoice);
    setPayment((p) => ({ ...p, amount: String(invoice.amountDue), reference: '' }));
    setPaymentError(null);
    setShowPaymentModal(true);
  };

  // Downloads the record as a CSV row (the portal has no stored PDFs).
  const handleDownload = (type: string, id: string) => {
    const pools: Record<string, readonly object[]> = {
      Order: loadedOrders,
      'Invoice PDF': loadedInvoices,
      'Receipt PDF': loadedReceipts,
      Document: loadedDocuments,
    };
    const record = (pools[type] ?? []).find((r: any) => r.id === id);
    if (!record) return;
    exportToCsv(`${type.replace(/\s+PDF$/, '').toLowerCase()}-${id}`, [record]);
  };

  const handlePrint = (type: string) => {
    printCurrentView();
    setToastMessage(`Printing ${type}...`);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const handleExport = () => {
    exportToCsv('statement-of-accounts', statementTransactions as unknown as Record<string, unknown>[]);
    setToastMessage('Statement exported successfully!');
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  // Records the customer's payment as a draft receipt in Finance > Payments;
  // it settles the invoice once it is approved and posted there.
  const handlePaymentSubmit = async () => {
    const invoice = selectedInvoice && financeInvoices.get(selectedInvoice.id);
    if (!invoice) {
      setPaymentError('This invoice is no longer available');
      return;
    }
    setPaymentSaving(true);
    setPaymentError(null);
    try {
      const saved = await InvoiceService.recordPayment(invoice, {
        paymentDate: payment.date,
        paymentMethod: payment.method as (typeof PAYMENT_METHODS)[number],
        amount: Number(payment.amount),
        reference: (payment.reference ?? '').trim() || undefined,
      });
      setShowPaymentModal(false);
      setFinanceReload((n) => n + 1);
      setToastMessage(`Receipt ${saved.paymentNumber} recorded as a draft in Finance > Payments`);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch (e) {
      setPaymentError(e instanceof Error ? e.message : 'Could not record the payment');
    } finally {
      setPaymentSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-screen">
      {loadError && (
        <div className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          <span>{loadError}</span>
        </div>
      )}
      {isLoading && (
        <div className="border-b border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading portal…
        </div>
      )}
      {/* Header */}
      <div className="bg-white border-b border-gray-200 flex-shrink-0">
        <div className="px-3">
          <div className="flex justify-between items-center py-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                {(customerInfo.name ?? '').split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">{customerInfo.company}</h1>
                <p className="text-sm text-gray-600">{customerInfo.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-xs px-2 py-1 rounded bg-yellow-50 text-yellow-800 border border-yellow-200">
                Staff preview of the customer portal
              </span>
              <Link
                href="/crm/customers/portal"
                className={buttonVariants({ variant: 'ghost' })}
              >
                <LogOut />
                <span className="hidden sm:inline">Back to portal users</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-gray-200 flex-shrink-0">
        <div className="px-3">
          <div className="flex space-x-3 overflow-x-auto">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'dashboard'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                Dashboard
              </div>
            </button>
            <button
              onClick={() => setActiveTab('orders')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'orders'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4" />
                Orders
              </div>
            </button>
            <button
              onClick={() => setActiveTab('invoices')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'invoices'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4" />
                Invoices
              </div>
            </button>
            <button
              onClick={() => setActiveTab('receipts')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'receipts'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4" />
                Receipts
              </div>
            </button>
            <button
              onClick={() => setActiveTab('statement')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'statement'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4" />
                Statement
              </div>
            </button>
            <button
              onClick={() => setActiveTab('support')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'support'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                Support
              </div>
            </button>
            <button
              onClick={() => setActiveTab('documents')}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
                activeTab === 'documents'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Documents
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Content - Scrollable Area */}
      <div className="flex-1 overflow-auto">
        <div className="px-3 py-6">
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <div className="space-y-2">
              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                <div className="bg-white rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <Package className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="text-xl font-semibold mb-1">{loadedOrders.length}</div>
                  <div className="text-sm text-gray-600">Total Orders</div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <Banknote className="w-5 h-5 text-green-600" />
                  </div>
                  <div className="text-xl font-semibold mb-1">
                    {compactMoney(loadedInvoices.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0), sharedCurrency(loadedInvoices))}
                  </div>
                  <div className="text-sm text-gray-600">Total Invoiced</div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <AlertCircle className={`w-8 h-8 ${customerInfo.currentBalance > 0 ? 'text-orange-600' : 'text-green-600'}`} />
                  </div>
                  <div className="text-xl font-semibold mb-1">{currencySign()}{(customerInfo.currentBalance ?? 0).toLocaleString()}</div>
                  <div className="text-sm text-gray-600">Current Balance</div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <MessageSquare className="w-5 h-5 text-purple-600" />
                  </div>
                  <div className="text-xl font-semibold mb-1">
                    {loadedTickets.filter(t => t.status === 'open' || t.status === 'in-progress').length}
                  </div>
                  <div className="text-sm text-gray-600">Active Tickets</div>
                </div>
              </div>

              {/* Account Summary */}
              <div className="bg-white rounded-lg border border-gray-200 p-3">
                <h2 className="text-base font-semibold mb-2">Account Summary</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Account Number</p>
                    <p className="text-base font-semibold">{customerInfo.accountNumber}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Credit Limit</p>
                    <p className="text-base font-semibold">{currencySign()}{(customerInfo.creditLimit ?? 0).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Available Credit</p>
                    <p className="text-base font-semibold text-green-600">
                      {currencySign()}{(customerInfo.creditLimit - customerInfo.currentBalance).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Recent Orders */}
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <div className="flex justify-between items-center">
                    <h2 className="text-base font-semibold">Recent Orders</h2>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      View All
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-gray-200">
                  {loadedOrders.slice(0, 3).map((order) => (
                    <div key={order.id} className="p-3 hover:bg-gray-50">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="font-semibold text-gray-900">{order.orderNumber}</h3>
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getOrderStatusColor(order.status)}`}>
                              {order.status}
                            </span>
                          </div>
                          <div className="text-sm text-gray-600">
                            {dateText(order.date)} • {order.items} items • {currencySign(order.currency)}{(order.total ?? 0).toLocaleString()}
                          </div>
                        </div>
                        <button
                          onClick={() => handleViewOrder(order)}
                          className="text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Activity */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="bg-white rounded-lg border border-gray-200">
                  <div className="p-3 border-b border-gray-200">
                    <h2 className="text-base font-semibold">Pending Invoices</h2>
                  </div>
                  <div className="divide-y divide-gray-200">
                    {loadedInvoices.filter(inv => inv.status !== 'paid').map((invoice) => (
                      <div key={invoice.id} className="p-3">
                        <div className="flex justify-between items-center">
                          <div>
                            <div className="font-medium">{invoice.invoiceNumber}</div>
                            <div className="text-sm text-gray-600">Due: {dateText(invoice.dueDate)}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold">{currencySign(invoice.currency)}{(invoice.amount ?? 0).toLocaleString()}</div>
                            <span className={`px-1.5 py-0.5 rounded text-xs ${getInvoiceStatusColor(invoice.status)}`}>
                              {invoice.status}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200">
                  <div className="p-3 border-b border-gray-200">
                    <h2 className="text-base font-semibold">Active Support Tickets</h2>
                  </div>
                  <div className="divide-y divide-gray-200">
                    {loadedTickets.filter(t => t.status !== 'closed' && t.status !== 'resolved').map((ticket) => (
                      <div key={ticket.id} className="p-3">
                        <div className="flex items-start gap-3">
                          <div className={`mt-1 p-1 rounded ${getTicketStatusColor(ticket.status)}`}>
                            {getTicketStatusIcon(ticket.status)}
                          </div>
                          <div className="flex-1">
                            <div className="font-medium mb-1">{ticket.subject}</div>
                            <div className="flex items-center gap-2 text-xs text-gray-600">
                              <span>{ticket.ticketNumber}</span>
                              <span>•</span>
                              <span className={`px-2 py-0.5 rounded ${getPriorityColor(ticket.priority)}`}>
                                {ticket.priority}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Orders Tab */}
          {activeTab === 'orders' && (
            <div className="space-y-3">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <div className="flex justify-between items-center mb-2">
                    <h2 className="text-base font-semibold">My Orders</h2>
                    <Link
                      href="/crm/quotes/create"
                      className={buttonVariants()}
                    >
                      <Package />
                      New Quote
                    </Link>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Search orders..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div className="divide-y divide-gray-200">
                  {shownOrders.length === 0 && (
                    <p className="p-3 text-sm text-gray-500">{searchTerm ? 'No orders match.' : 'No orders yet.'}</p>
                  )}
                  {shownOrders.map((order) => (
                    <div key={order.id} className="p-3 hover:bg-gray-50">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-sm font-semibold">{order.orderNumber}</h3>
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getOrderStatusColor(order.status)}`}>
                              {order.status}
                            </span>
                          </div>
                          <div className="text-sm text-gray-600">
                            Order Date: {dateText(order.date)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-base font-semibold text-gray-900">{currencySign(order.currency)}{(order.total ?? 0).toLocaleString()}</div>
                          <div className="text-sm text-gray-600">{order.items} items</div>
                        </div>
                      </div>


                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => handleViewOrder(order)}
                        >
                          <Eye />
                          View Details
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => handleDownload('Order', order.id)}
                        >
                          <Download />
                          Download
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Invoices Tab */}
          {activeTab === 'invoices' && (
            <div className="space-y-2">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <h2 className="text-base font-semibold mb-2">Invoices</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Paid</div>
                      <div className="text-xl font-semibold text-gray-900">
                        {currencySign(sharedCurrency(loadedInvoices))}{loadedInvoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + (Number(i.amount) || 0), 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Pending</div>
                      <div className="text-xl font-semibold text-gray-900">
                        {currencySign(sharedCurrency(loadedInvoices))}{loadedInvoices.filter(i => i.status === 'pending').reduce((sum, i) => sum + (Number(i.amount) || 0), 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Overdue</div>
                      <div className="text-xl font-semibold text-gray-900">
                        {currencySign(sharedCurrency(loadedInvoices))}{loadedInvoices.filter(i => i.status === 'overdue').reduce((sum, i) => sum + (Number(i.amount) || 0), 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-gray-200">
                  {loadedInvoices.map((invoice) => (
                    <div key={invoice.id} className="p-3 hover:bg-gray-50">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-sm font-semibold">{invoice.invoiceNumber}</h3>
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getInvoiceStatusColor(invoice.status)}`}>
                              {invoice.status}
                            </span>
                          </div>
                          <div className="text-sm text-gray-600">
                            Issued: {dateText(invoice.date)} • Due: {dateText(invoice.dueDate)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-semibold text-gray-900">{currencySign(invoice.currency)}{(invoice.amount ?? 0).toLocaleString()}</div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => handleViewInvoice(invoice)}
                        >
                          <Eye />
                          View Invoice
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => handleDownload('Invoice PDF', invoice.id)}
                        >
                          <Download />
                          Download PDF
                        </Button>
                        {invoice.status !== 'paid' && (
                          <Button
                            onClick={() => handlePayInvoice(invoice)}
                          >
                            Record Payment
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Receipts Tab */}
          {activeTab === 'receipts' && (
            <div className="space-y-2">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <div className="flex justify-between items-center mb-2">
                    <h2 className="text-base font-semibold">Payment Receipts</h2>
                    <Button
                      variant="outline"
                      onClick={() => handlePrint('All Receipts')}
                    >
                      <Printer />
                      Print All
                    </Button>
                  </div>
                  <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm text-gray-600 mb-1">Total Payments Received</div>
                        <div className="text-xl font-semibold text-gray-900">
                          {currencySign()}{loadedReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0).toLocaleString()}
                        </div>
                      </div>
                      <Receipt className="h-4 w-4 text-gray-400" />
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-gray-200">
                  {loadedReceipts.map((receipt) => (
                    <div key={receipt.id} className="p-3 hover:bg-gray-50">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <Receipt className="w-4 h-4 text-green-600" />
                            <h3 className="text-sm font-semibold">{receipt.receiptNumber}</h3>
                            <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">
                              Paid
                            </span>
                          </div>
                          <div className="text-sm text-gray-600 space-y-1 ml-8">
                            <div>Invoice: <span className="font-medium">{receipt.invoiceNumber}</span></div>
                            <div>Payment Date: {dateText(receipt.date)}</div>
                            <div>Payment Method: <span className="font-medium">{receipt.paymentMethod}</span></div>
                            <div>Transaction ID: <span className="font-mono text-xs">{receipt.transactionId}</span></div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-semibold text-green-600">{currencySign()}{(receipt.amount ?? 0).toLocaleString()}</div>
                        </div>
                      </div>

                      <div className="flex gap-2 ml-8">
                        <Button
                          variant="outline"
                          onClick={() => handleViewReceipt(receipt)}
                        >
                          <Eye />
                          View Receipt
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => handleDownload('Receipt PDF', receipt.id)}
                        >
                          <Download />
                          Download PDF
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => handlePrint(`Receipt ${receipt.receiptNumber}`)}
                        >
                          <Printer />
                          Print
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Statement of Accounts Tab */}
          {activeTab === 'statement' && (
            <div className="space-y-3">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <div className="flex justify-between items-center mb-2">
                    <h2 className="text-base font-semibold">Statement of Accounts</h2>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={handleExport}
                      >
                        <Download />
                        Export
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handlePrint('Statement of Accounts')}
                      >
                        <Printer />
                        Print
                      </Button>
                    </div>
                  </div>

                  {/* Account Summary */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Opening Balance</div>
                      <div className="text-xl font-semibold text-gray-900">{currencySign()}{(statementSummary?.opening ?? 0).toLocaleString()}</div>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Total Debits</div>
                      <div className="text-xl font-semibold text-gray-900">
                        {currencySign()}{statementTransactions.reduce((sum, t) => sum + (Number(t.debit) || 0), 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Total Credits</div>
                      <div className="text-xl font-semibold text-gray-900">
                        {currencySign()}{statementTransactions.reduce((sum, t) => sum + (Number(t.credit) || 0), 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="text-sm text-gray-600 mb-1">Closing Balance</div>
                      <div className="text-xl font-semibold text-gray-900">{currencySign()}{(statementSummary?.closing ?? 0).toLocaleString()}</div>
                    </div>
                  </div>

                  {/* Date Range Filter */}
                  <div className="flex gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">From Date</label>
                      <input
                        type="date"
                        value={statementFrom}
                        onChange={(e) => setStatementFrom(e.target.value)}
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">To Date</label>
                      <input
                        type="date"
                        value={statementTo}
                        onChange={(e) => setStatementTo(e.target.value)}
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        type="button"
                        onClick={() => setStatementRange({ from: statementFrom, to: statementTo })}
                      >
                        Apply Filter
                      </Button>
                    </div>
                  </div>
                </div>

                {statementError && <p className="px-3 py-2 text-sm text-red-600">{statementError}</p>}
                {statementSummary && (
                  <p className="px-3 py-1 text-xs text-gray-500">
                    Posted ledger, {statementSummary.from} to {statementSummary.to}
                  </p>
                )}
                {/* Transactions Table */}
                <div className="overflow-x-auto">
                  <DataGrid search={false}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Reference</th>
                        <th>Description</th>
                        <th className="text-right">Debit</th>
                        <th className="text-right">Credit</th>
                        <th className="text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statementTransactions.map((transaction) => (
                        <tr key={transaction.id}>
                          <td>
                            {dateText(transaction.date)}
                          </td>
                          <td>
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                              transaction.type === 'invoice' ? 'bg-blue-100 text-blue-700' :
                              transaction.type === 'payment' ? 'bg-green-100 text-green-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {transaction.type}
                            </span>
                          </td>
                          <td className="font-medium">
                            {transaction.reference}
                          </td>
                          <td className="text-gray-600">
                            {transaction.description}
                          </td>
                          <td className="text-right text-red-600 font-medium">
                            {transaction.debit > 0 ? `${currencySign()}${(transaction.debit ?? 0).toLocaleString()}` : '-'}
                          </td>
                          <td className="text-right text-green-600 font-medium">
                            {transaction.credit > 0 ? `${currencySign()}${(transaction.credit ?? 0).toLocaleString()}` : '-'}
                          </td>
                          <td className="text-right font-semibold">
                            {currencySign()}{(transaction.balance ?? 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-gray-50">
                      <tr>
                        <td colSpan={4} className="font-semibold text-right">
                          Total:
                        </td>
                        <td className="text-right text-red-600 font-semibold">
                          {currencySign()}{statementTransactions.reduce((sum, t) => sum + (Number(t.debit) || 0), 0).toLocaleString()}
                        </td>
                        <td className="text-right text-green-600 font-semibold">
                          {currencySign()}{statementTransactions.reduce((sum, t) => sum + (Number(t.credit) || 0), 0).toLocaleString()}
                        </td>
                        <td className="text-right font-semibold">
                          {currencySign()}{(customerInfo.currentBalance ?? 0).toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </DataGrid>
                </div>
              </div>
            </div>
          )}

          {/* Support Tab */}
          {activeTab === 'support' && (
            <div className="space-y-2">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <div className="flex justify-between items-center">
                    <h2 className="text-base font-semibold">Support Tickets</h2>
                    <Button
                      type="button"
                      onClick={() => setNewTicketOpen(true)}
                      disabled={!portalCustomerId}
                    >
                      <MessageSquare />
                      New Ticket
                    </Button>
                  </div>
                </div>

                <div className="divide-y divide-gray-200">
                  {loadedTickets.map((ticket) => (
                    <div key={ticket.id} className="p-3 hover:bg-gray-50">
                      <div className="flex items-start gap-2">
                        <div className={`mt-1 p-2 rounded-lg ${getTicketStatusColor(ticket.status)}`}>
                          {getTicketStatusIcon(ticket.status)}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="font-semibold text-gray-900">{ticket.subject}</h3>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${getPriorityColor(ticket.priority)}`}>
                              {ticket.priority} priority
                            </span>
                          </div>
                          <div className="text-sm text-gray-600 mb-2">
                            {ticket.ticketNumber} • Created: {dateText(ticket.createdAt)} •
                            Last Update: {dateText(ticket.lastUpdate)}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getTicketStatusColor(ticket.status)}`}>
                              {ticket.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => openTicket(ticket.id)}
                              className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                            >
                              View Details
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Documents Tab */}
          {activeTab === 'documents' && (
            <div className="space-y-3">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-3 border-b border-gray-200">
                  <h2 className="text-base font-semibold mb-2">Document Library</h2>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Search documents..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div className="divide-y divide-gray-200">
                  {loadedDocuments.filter((d) => rowMatches(d, searchTerm)).map((document) => (
                    <div key={document.id} className="p-3 hover:bg-gray-50">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-2 flex-1">
                          <div className="flex-shrink-0 text-gray-400">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="flex-1">
                            <h3 className="font-semibold text-gray-900 mb-1">{document.name}</h3>
                            <div className="flex items-center gap-3 text-sm text-gray-600">
                              <span className="px-2 py-1 bg-gray-100 rounded text-xs">{document.category}</span>
                              <span>{document.type}</span>
                              <span>•</span>
                              <span>{document.size}</span>
                              <span>•</span>
                              <span>Uploaded {dateText(document.uploadDate)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewDocument(document)}
                          >
                            <Eye />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDownload('Document', document.id)}
                          >
                            <Download />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Order View Modal */}
      {showOrderModal && selectedOrder && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="text-sm font-semibold">{selectedOrder.orderNumber}</h3>
                <p className="text-sm text-gray-500">Order Date: {dateText(selectedOrder.date)}</p>
              </div>
              <button
                onClick={() => setShowOrderModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-sm text-gray-600">Status</p>
                  <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getOrderStatusColor(selectedOrder.status)}`}>
                    {selectedOrder.status}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Amount</p>
                  <p className="text-base font-semibold">{currencySign(selectedOrder.currency)}{(selectedOrder.total ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Items</p>
                  <p className="text-base font-semibold">{selectedOrder.items}</p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-sm text-gray-600 mb-2">Order Items</p>
                {selectedOrder.lines.length === 0 && <p className="text-sm text-gray-500">This order has no items.</p>}
                {selectedOrder.lines.map((line, i) => (
                  <div key={i} className="flex justify-between gap-2 py-1 text-sm">
                    <span>{line.name}</span>
                    <span className="text-right text-gray-600">{line.quantity} {line.unit}, {currencySign(selectedOrder.currency)}{line.total.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowOrderModal(false)}
              >
                Close
              </Button>
              <Button
                onClick={() => handleDownload('Order', selectedOrder.id)}
              >
                Download
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice View Modal */}
      {showInvoiceModal && selectedInvoice && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="text-sm font-semibold">{selectedInvoice.invoiceNumber}</h3>
                <p className="text-sm text-gray-500">Issue Date: {dateText(selectedInvoice.date)}</p>
              </div>
              <button
                onClick={() => setShowInvoiceModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-sm text-gray-600">Status</p>
                  <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-xs font-medium ${getInvoiceStatusColor(selectedInvoice.status)}`}>
                    {selectedInvoice.status}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Amount Due</p>
                  <p className="text-xl font-semibold">{currencySign(selectedInvoice.currency)}{(selectedInvoice.amount ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Due Date</p>
                  <p className="text-base font-semibold">{dateText(selectedInvoice.dueDate)}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Days Until Due</p>
                  <p className="text-base font-semibold">
                    {Math.ceil((new Date(selectedInvoice.dueDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))} days
                  </p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-sm text-gray-600 mb-2">Invoice Details</p>
                {(financeInvoices.get(selectedInvoice.id)?.lineItems ?? []).length === 0 && <p className="text-sm text-gray-500">This invoice has no lines.</p>}
                {(financeInvoices.get(selectedInvoice.id)?.lineItems ?? []).map((line: any, i: number) => (
                  <div key={i} className="flex justify-between gap-2 py-1 text-sm">
                    <span>{line.productName || line.description || `Line ${i + 1}`}</span>
                    <span className="text-right text-gray-600">{Number(line.quantity) || 0} {line.unit ?? ''}, {currencySign(financeInvoices.get(selectedInvoice.id)?.currency)}{(Number(line.amount) || 0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowInvoiceModal(false)}
              >
                Close
              </Button>
              <Button
                variant="outline"
                onClick={() => handleDownload('Invoice PDF', selectedInvoice.id)}
              >
                Download PDF
              </Button>
              {selectedInvoice.status !== 'paid' && (
                <Button
                  onClick={() => {
                    setShowInvoiceModal(false);
                    handlePayInvoice(selectedInvoice);
                  }}
                >
                  Record Payment
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Receipt View Modal */}
      {showReceiptModal && selectedReceipt && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="text-sm font-semibold">{selectedReceipt.receiptNumber}</h3>
                <p className="text-sm text-gray-500">Payment Date: {dateText(selectedReceipt.date)}</p>
              </div>
              <button
                onClick={() => setShowReceiptModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="rounded-lg mb-2 px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle className="h-4 w-4 text-gray-400" />
                  <p className="text-sm font-semibold text-gray-600">Payment Confirmed</p>
                </div>
                <p className="text-xl font-semibold text-gray-900">{currencySign()}{(selectedReceipt.amount ?? 0).toLocaleString()}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-sm text-gray-600">Invoice Number</p>
                  <p className="text-base font-semibold">{selectedReceipt.invoiceNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Payment Method</p>
                  <p className="text-base font-semibold">{selectedReceipt.paymentMethod}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-sm text-gray-600">Transaction ID</p>
                  <p className="text-sm font-mono bg-gray-100 p-2 rounded">{selectedReceipt.transactionId}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowReceiptModal(false)}
              >
                Close
              </Button>
              <Button
                variant="outline"
                onClick={() => handleDownload('Receipt PDF', selectedReceipt.id)}
              >
                Download PDF
              </Button>
              <Button
                onClick={() => handlePrint(`Receipt ${selectedReceipt.receiptNumber}`)}
              >
                Print
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Document View Modal */}
      {showDocumentModal && selectedDocument && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="text-sm font-semibold">{selectedDocument.name}</h3>
                <p className="text-sm text-gray-500">Uploaded: {dateText(selectedDocument.uploadDate)}</p>
              </div>
              <button
                onClick={() => setShowDocumentModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-sm text-gray-600">Category</p>
                  <span className="inline-block mt-1 px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                    {selectedDocument.category}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-gray-600">File Type</p>
                  <p className="text-base font-semibold">{selectedDocument.type}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">File Size</p>
                  <p className="text-base font-semibold">{selectedDocument.size}</p>
                </div>
              </div>

              <div className="bg-gray-100 rounded-lg p-3 text-center">
                <FileText className="w-5 h-5 text-gray-400 mb-2" />
                <p className="text-gray-600">Document preview would be displayed here</p>
              </div>
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowDocumentModal(false)}
              >
                Close
              </Button>
              <Button
                onClick={() => handleDownload('Document', selectedDocument.id)}
              >
                Download
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPaymentModal && selectedInvoice && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 max-w-md w-full">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="text-sm font-semibold">Record Payment</h3>
                <p className="text-sm text-gray-500">{selectedInvoice.invoiceNumber}</p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600 mb-1">Still owed</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign(selectedInvoice.currency)}{(selectedInvoice.amountDue ?? 0).toLocaleString()}</p>
              </div>
              <p className="text-xs text-gray-500">
                Records the payment as a draft receipt in Finance &gt; Payments. It settles the invoice once it is approved and posted there.
              </p>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Payment Method</label>
                <select
                  value={payment.method}
                  onChange={(e) => setPayment((p) => ({ ...p, method: e.target.value }))}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Amount Received</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={payment.amount}
                    onChange={(e) => setPayment((p) => ({ ...p, amount: e.target.value }))}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Payment Date</label>
                  <input
                    type="date"
                    value={payment.date}
                    onChange={(e) => setPayment((p) => ({ ...p, date: e.target.value }))}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Reference (UTR, cheque no.)</label>
                <input
                  type="text"
                  value={payment.reference}
                  onChange={(e) => setPayment((p) => ({ ...p, reference: e.target.value }))}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              {paymentError && <p className="text-sm text-red-600">{paymentError}</p>}
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowPaymentModal(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handlePaymentSubmit}
                disabled={paymentSaving}
              >
                {paymentSaving ? 'Recording…' : 'Record Payment'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {showToast && (
        <div className="fixed bottom-4 right-4 bg-green-600 text-white px-3 py-2 rounded-lg shadow-xl flex items-center gap-2 z-50">
          <CheckCircle className="h-4 w-4" />
          {toastMessage}
        </div>
      )}
      {ticketError && (
        <div className="fixed bottom-4 left-4 z-50 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{ticketError}</div>
      )}

      {ticketDetail && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-start px-3 py-2 border-b">
              <div>
                <h2 className="font-semibold text-gray-900">{ticketDetail.subject}</h2>
                <p className="text-xs text-gray-500">
                  {ticketDetail.ticketNumber} · {ticketDetail.status} · {ticketDetail.priority} priority
                </p>
              </div>
              <Button variant="ghost" size="icon" type="button" onClick={() => setTicketDetail(null)} aria-label="Close">
                <XCircle />
              </Button>
            </div>
            <div className="p-3 space-y-2 text-sm overflow-y-auto">
              <p className="whitespace-pre-wrap text-gray-800">{ticketDetail.description}</p>
              <dl className="grid grid-cols-3 gap-2">
                <dt className="text-gray-500">Assigned to</dt>
                <dd className="col-span-2">{ticketDetail.assignedToName || 'Unassigned'}</dd>
                <dt className="text-gray-500">Created</dt>
                <dd className="col-span-2">{ticketDetail.createdAt ? dateTimeText(ticketDetail.createdAt) : '—'}</dd>
                {ticketDetail.resolution && (
                  <>
                    <dt className="text-gray-500">Resolution</dt>
                    <dd className="col-span-2 whitespace-pre-wrap">{ticketDetail.resolution}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>
        </div>
      )}

      {newTicketOpen && (
        <PortalNewTicketDialog
          customerId={portalCustomerId}
          customerName={customerInfo.company}
          contactName={customerInfo.name}
          contactEmail={customerInfo.email}
          onClose={() => setNewTicketOpen(false)}
          onCreated={(t) => {
            setLoadedTickets((prev) => [
              {
                id: t.id,
                ticketNumber: t.ticketNumber,
                subject: t.subject,
                status: 'open',
                priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
                createdAt: String(t.createdAt ?? '').slice(0, 10),
                lastUpdate: String(t.updatedAt ?? t.createdAt ?? '').slice(0, 10),
              },
              ...prev,
            ]);
            setNewTicketOpen(false);
          }}
        />
      )}
    </div>
  );
}

function PortalNewTicketDialog({
  customerId,
  customerName,
  contactName,
  contactEmail,
  onClose,
  onCreated,
}: {
  customerId: string;
  customerName: string;
  contactName: string;
  contactEmail: string;
  onClose: () => void;
  onCreated: (ticket: any) => void;
}) {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState(() => listStart('priority_basic'));
  const [type, setType] = useState(() => listStart('crm_portal_type'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!subject.trim() || !description.trim()) return setError('Subject and description are required.');
    setBusy(true);
    setError(null);
    try {
      const created = await crmService.tickets.create({
        subject: subject.trim(),
        description: description.trim(),
        priority,
        type,
        status: 'open',
        source: 'web',
        customerId,
        customerName: customerName || undefined,
        contactName: contactName || undefined,
        contactEmail: contactEmail || undefined,
      } as any);
      onCreated(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the ticket');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="New support ticket" subtitle={customerName} onClose={onClose} onSubmit={save} submitLabel="Create ticket" busy={busy} error={error}>
      <label className="block text-sm">
        <span className="block font-medium text-gray-700 mb-1">Subject</span>
        <input className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="block font-medium text-gray-700 mb-1">Description</span>
        <textarea className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Type</span>
          <ListSelect list="crm_portal_type" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={type} onChange={(e) => setType(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="block font-medium text-gray-700 mb-1">Priority</span>
          <ListSelect list="priority_basic" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={priority} onChange={(e) => setPriority(e.target.value)} />
        </label>
      </div>
    </Shell>
  );
}
