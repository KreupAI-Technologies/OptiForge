'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentOf } from '@/lib/date-text';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  Plus,
  Clock,
  CheckCircle,
  AlertCircle,
  Package,
  Wrench,
  ShieldCheck,
  PhoneCall,
  ChevronRight,
  Monitor,
  Calendar,
  CreditCard,
  FileText,
  LifeBuoy,
} from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import {
    afterSalesRequests,
    ServiceRequest,
    ServiceRequestInput,
    SR_STATUS_LABEL,
    SR_STATUS_TONE,
    SrPriority,
    humanise,
} from '@/services/after-sales-requests.service';
import { warrantyService, Warranty } from '@/services/warranty.service';
import { contractService } from '@/services/service-contract.service';
import { AfterSalesKnowledgeService, apiErrorMessage } from '@/services/after-sales-knowledge.service';

const BASE = '/after-sales-service';
const OPEN_STATES = ['open', 'acknowledged', 'in_progress', 'on_hold'];

type RequestKind = 'request' | 'booking' | 'incident' | 'callback';

const KIND_PRESET: Record<RequestKind, { title: string; serviceType: string; channel: string; subject: string }> = {
    request: { title: 'New Service Request', serviceType: 'repair', channel: 'web_portal', subject: '' },
    booking: { title: 'Book a Service Visit', serviceType: 'preventive_maintenance', channel: 'web_portal', subject: 'Scheduled service visit' },
    incident: { title: 'Report an Incident', serviceType: 'breakdown', channel: 'web_portal', subject: '' },
    callback: { title: 'Request a Callback', serviceType: 'consultation', channel: 'phone', subject: 'Callback requested' },
};

interface HelpItem {
    id: string;
    title: string;
    kind: string;
    href: string;
}

interface RequestForm {
    subject: string;
    description: string;
    priority: SrPriority;
    productName: string;
    serialNumber: string;
    preferredServiceDate: string;
    contactPhone: string;
}

export default function CustomerSelfServicePortal() {
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
    const [customers, setCustomers] = useState<CustomerOption[]>([]);
    const [customerId, setCustomerId] = useState('');

    const [requests, setRequests] = useState<ServiceRequest[]>([]);
    const [warranties, setWarranties] = useState<Warranty[]>([]);
    const [activeContracts, setActiveContracts] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [help, setHelp] = useState<HelpItem[]>([]);

    const [formKind, setFormKind] = useState<RequestKind | null>(null);
    const [form, setForm] = useState<RequestForm>({
        subject: '',
        description: '',
        priority: 'medium',
        productName: '',
        serialNumber: '',
        preferredServiceDate: '',
        contactPhone: '',
    });
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        customer360Service
            .customers()
            .then(setCustomers)
            .catch(() => setCustomers([]));
        Promise.all([
            AfterSalesKnowledgeService.listArticles({ status: 'published' }).catch(() => []),
            AfterSalesKnowledgeService.listFaqs({ status: 'active' }).catch(() => []),
            AfterSalesKnowledgeService.listGuides({ status: 'published' }).catch(() => []),
        ]).then(([articles, faqs, guides]) => {
            setHelp([
                ...articles.map((a) => ({ id: a.id, title: a.title, kind: 'Article', href: `${BASE}/knowledge/articles` })),
                ...guides.map((g) => ({ id: g.id, title: g.title, kind: 'Troubleshooting', href: `${BASE}/knowledge/troubleshooting` })),
                ...faqs.map((f) => ({ id: f.id, title: f.question, kind: 'FAQ', href: `${BASE}/knowledge/faqs` })),
            ]);
        });
    }, []);

    const loadCustomer = useCallback(async (id: string) => {
        if (!id) {
            setRequests([]);
            setWarranties([]);
            setActiveContracts(0);
            return;
        }
        setIsLoading(true);
        setLoadError(null);
        try {
            const [srs, ws, contracts] = await Promise.all([
                afterSalesRequests.list({ customerId: id }),
                warrantyService.list({ customerId: id }),
                contractService.list({ customerId: id, state: 'active,expiring' }),
            ]);
            setRequests(srs);
            setWarranties(ws);
            setActiveContracts(contracts.length);
        } catch (err) {
            setLoadError(apiErrorMessage(err, 'Failed to load the customer’s service records'));
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCustomer(customerId);
    }, [customerId, loadCustomer]);

    const customer = customers.find((c) => c.id === customerId);
    const activeRequests = requests.filter((r) => OPEN_STATES.includes(r.status));
    const coveredCount = warranties.filter((w) => w.state === 'active' || w.state === 'expiring').length;
    const coverage = warranties.length ? percentOf(coveredCount, warranties.length) : 0;

    const helpShown = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const list = q ? help.filter((h) => (h.title ?? '').toLowerCase().includes(q)) : help;
        return list.slice(0, q ? 10 : 4);
    }, [help, searchQuery]);

    const openForm = (kind: RequestKind) => {
        if (!customerId) {
            toast({ title: 'Choose the customer first', variant: 'destructive' });
            return;
        }
        setForm({
            subject: KIND_PRESET[kind].subject,
            description: '',
            priority: kind === 'incident' ? 'high' : 'medium',
            productName: '',
            serialNumber: '',
            preferredServiceDate: '',
            contactPhone: '',
        });
        setFormError(null);
        setFormKind(kind);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formKind) return;
        if ((form.subject ?? '').trim().length < 3) {
            setFormError('Describe the request in a few words (at least 3 characters).');
            return;
        }
        const preset = KIND_PRESET[formKind];
        const body: ServiceRequestInput = {
            customerId,
            subject: (form.subject ?? '').trim(),
            description: (form.description ?? '').trim() || undefined,
            priority: form.priority,
            serviceType: preset.serviceType,
            channel: preset.channel,
            productName: (form.productName ?? '').trim() || undefined,
            serialNumber: (form.serialNumber ?? '').trim() || undefined,
            preferredServiceDate: form.preferredServiceDate || undefined,
            contactPhone: (form.contactPhone ?? '').trim() || undefined,
        };
        setSaving(true);
        setFormError(null);
        try {
            const sr = await afterSalesRequests.create(body);
            setRequests((prev) => [sr, ...prev]);
            toast({ title: `Service request ${sr.requestNumber} created` });
            setFormKind(null);
        } catch (err) {
            setFormError(apiErrorMessage(err, 'Could not create the service request'));
        } finally {
            setSaving(false);
        }
    };

    const pickEquipment = (w: Warranty) => {
        setForm((f) => ({ ...f, productName: w.productName, serialNumber: w.serialNumber }));
    };

    const quickActions = [
        { title: 'New Request', icon: Plus, color: 'bg-blue-600', onClick: () => openForm('request') },
        { title: 'Register Asset', icon: ShieldCheck, color: 'bg-green-600', href: `${BASE}/warranties/add` },
        { title: 'Order Parts', icon: Package, color: 'bg-amber-600', href: `${BASE}/parts` },
        { title: 'Book Service', icon: Calendar, color: 'bg-indigo-600', onClick: () => openForm('booking') },
    ];

    const forms = [
        { title: 'Warranty Claim', desc: 'Report issues under coverage', icon: ShieldCheck, href: `${BASE}/warranties/claims` },
        { title: 'Service Feedback', desc: 'Rate a completed service', icon: FileText, href: `${BASE}/feedback/ratings` },
        { title: 'Part Return Request', desc: 'Send back unused components', icon: Package, href: `${BASE}/parts/returns` },
        { title: 'Incident Report', desc: 'Report a breakdown or safety issue', icon: AlertCircle, onClick: () => openForm('incident') },
    ];

    return (
        <div className="p-3 bg-slate-50">
            <div className="w-full mb-3">
                <div className="rounded-lg p-3 relative overflow-hidden bg-white border border-gray-200 text-gray-900">
                    <div className="relative z-10 max-w-2xl space-y-3">
                        <h1 className="text-xl font-semibold">How can we help you today?</h1>
                        <p className="text-gray-600 text-base">
                            Search the knowledge base for instant answers or manage a customer&apos;s service requests.
                        </p>
                        <select
                            value={customerId}
                            onChange={(e) => setCustomerId(e.target.value)}
                            className="w-full px-4 py-3 rounded-lg text-gray-900 outline-none"
                            aria-label="Customer"
                        >
                            <option value="">Choose the customer…</option>
                            {customers.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.customerName}
                                </option>
                            ))}
                        </select>
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                            <input
                                type="text"
                                placeholder="Search troubleshooting guides, articles and FAQs..."
                                className="w-full pl-12 pr-4 py-4 rounded-lg text-gray-900 outline-none text-lg"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="absolute right-0 bottom-0 top-0 w-1/3 hidden lg:block opacity-20 pointer-events-none">
                        <LifeBuoy className="w-full h-full p-3 text-gray-900" />
                    </div>
                </div>
            </div>

            {loadError && (
                <div className="mb-2 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <span className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        {loadError}
                    </span>
                    <button onClick={() => loadCustomer(customerId)} className="font-medium underline">
                        Retry
                    </button>
                </div>
            )}

            <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-2">
                <div className="lg:col-span-2 space-y-2">
                    <section>
                        <h2 className="text-base font-semibold text-gray-900 mb-2 px-1">Quick Actions</h2>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {quickActions.map((action) => {
                                const body = (
                                    <>
                                        <div className="flex-shrink-0 text-gray-400">
                                            <action.icon className="h-4 w-4" />
                                        </div>
                                        <span className="text-sm font-semibold text-gray-700">{action.title}</span>
                                    </>
                                );
                                const cls =
                                    'flex flex-col items-center justify-center p-3 bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md hover:border-blue-100 transition-all group';
                                return action.href ? (
                                    <Link key={action.title} href={action.href} className={cls}>
                                        {body}
                                    </Link>
                                ) : (
                                    <button key={action.title} onClick={action.onClick} className={cls}>
                                        {body}
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                        <div className="p-3 border-b border-gray-100 flex items-center justify-between">
                            <h2 className="text-base font-semibold text-gray-900">Active Service Requests</h2>
                            <Link href={`${BASE}/service-requests`} className="text-blue-600 hover:underline text-sm font-medium">
                                View all history
                            </Link>
                        </div>
                        <div className="divide-y divide-gray-50">
                            {!customerId && <p className="p-3 text-sm text-gray-500">Choose the customer to see their requests.</p>}
                            {customerId && isLoading && <p className="p-3 text-sm text-gray-500">Loading…</p>}
                            {customerId && !isLoading && activeRequests.length === 0 && (
                                <p className="p-3 text-sm text-gray-500">No open service requests for {customer?.customerName ?? 'this customer'}.</p>
                            )}
                            {activeRequests.map((sr) => (
                                <Link
                                    key={sr.id}
                                    href={`${BASE}/service-requests/view/${sr.id}`}
                                    className="block p-3 hover:bg-slate-50 transition-colors group"
                                >
                                    <div className="flex items-start justify-between">
                                        <div className="flex gap-2">
                                            <div className={`mt-1 p-2 rounded-lg ${['critical', 'high'].includes(sr.priority) ? 'bg-red-50' : 'bg-gray-50'}`}>
                                                <AlertCircle className={`h-5 w-5 ${['critical', 'high'].includes(sr.priority) ? 'text-red-600' : 'text-gray-400'}`} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-xs font-semibold text-gray-400">#{sr.requestNumber}</span>
                                                    <span className="text-gray-300">•</span>
                                                    <span className="text-xs font-medium text-gray-500 capitalize">{humanise(sr.serviceType)}</span>
                                                </div>
                                                <h3 className="text-sm font-semibold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">{sr.subject}</h3>
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${SR_STATUS_TONE[sr.status]}`}>{SR_STATUS_LABEL[sr.status]}</span>
                                                    <span className="flex items-center gap-1.5 text-xs text-gray-500 font-medium whitespace-nowrap">
                                                        <Clock className="h-3.5 w-3.5" />
                                                        Updated {dateText(sr.updatedAt, 'en-IN')}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-blue-500 transition-colors" />
                                    </div>
                                </Link>
                            ))}
                        </div>
                        <div className="bg-gray-50 p-3 text-center">
                            <button onClick={() => openForm('incident')} className="text-sm font-semibold text-blue-600 hover:text-blue-700">
                                Submit a new incident request
                            </button>
                        </div>
                    </section>

                    <section>
                        <div className="flex items-center justify-between mb-2 px-1">
                            <h2 className="text-base font-semibold text-gray-900">Registered Equipment</h2>
                            <Link href={`${BASE}/warranties/add`} className="text-blue-600 hover:underline text-sm font-medium">
                                Add more
                            </Link>
                        </div>
                        {customerId && !isLoading && warranties.length === 0 && (
                            <p className="text-sm text-gray-500 px-1">No equipment registered under warranty for this customer.</p>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {warranties.map((w) => {
                                const covered = w.state === 'active' || w.state === 'expiring';
                                return (
                                    <div key={w.id} className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
                                        <div className="flex-shrink-0 text-gray-400">
                                            <Package className="h-4 w-4" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-semibold text-gray-900 truncate">{w.productName}</h3>
                                            <p className="text-sm text-gray-500 mb-2">
                                                {w.productCode ?? w.warrantyNumber} • {w.serialNumber}
                                            </p>
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`flex items-center gap-1 text-xs font-semibold uppercase px-2 py-0.5 rounded ${
                                                        covered ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                                    }`}
                                                >
                                                    {covered ? <ShieldCheck className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                                                    {w.state}
                                                </span>
                                                <span className="text-xs text-gray-400 font-medium">Cover ends {String(w.coverEnd).slice(0, 10)}</span>
                                            </div>
                                        </div>
                                        <Link
                                            href={`${BASE}/warranties/view/${w.id}`}
                                            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-full"
                                            aria-label="Open warranty"
                                        >
                                            <Monitor className="h-4 w-4" />
                                        </Link>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                </div>

                <div className="space-y-2">
                    <div className="bg-white p-3 rounded-lg border border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                            <CheckCircle className="h-4 w-4 text-green-600" />
                            Protection Status
                        </h3>
                        <div className="space-y-2">
                            <div>
                                <div className="flex justify-between text-sm font-semibold mb-2">
                                    <span className="text-gray-600 text-xs">Warranty Coverage</span>
                                    <span className="text-green-600">
                                        {customerId ? `${coveredCount} of ${warranties.length} covered` : '—'}
                                    </span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2">
                                    <div className="bg-green-500 h-2 rounded-full" style={{ width: `${coverage}%` }} />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="p-3 bg-slate-50 rounded-lg">
                                    <p className="text-xs font-semibold text-gray-400 mb-1">Active AMCs</p>
                                    <p className="text-xl font-semibold text-gray-800">{customerId ? activeContracts : '—'}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-lg">
                                    <p className="text-xs font-semibold text-gray-400 mb-1">Open Requests</p>
                                    <p className="text-xl font-semibold text-gray-800">{customerId ? activeRequests.length : '—'}</p>
                                </div>
                            </div>
                            <Link
                                href={`${BASE}/service-contracts/add`}
                                className="w-full py-3 bg-slate-900 text-white rounded-lg font-semibold hover:bg-black transition-colors flex items-center justify-center gap-2"
                            >
                                Upgrade Protection
                                <CreditCard className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                        <div className="p-3 border-b border-gray-100">
                            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                                {searchQuery.trim() ? 'Search results' : 'Featured help'}
                            </h3>
                        </div>
                        <div className="p-3 space-y-2">
                            {helpShown.length === 0 && <p className="text-sm text-gray-500">No matching help articles.</p>}
                            {helpShown.map((item) => (
                                <Link key={`${item.kind}-${item.id}`} href={item.href} className="flex items-center justify-between group">
                                    <span className="text-sm font-medium text-gray-600 group-hover:text-blue-600 transition-colors truncate pr-4">
                                        {item.title}
                                        <span className="ml-2 text-xs text-gray-400 capitalize">{item.kind}</span>
                                    </span>
                                    <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-blue-500" />
                                </Link>
                            ))}
                        </div>
                        <div className="p-3 pt-0">
                            <Link
                                href={`${BASE}/knowledge`}
                                className="block text-center w-full py-3 border-2 border-slate-100 text-slate-600 rounded-lg font-semibold hover:bg-slate-50 transition-colors"
                            >
                                Go to Knowledge Base
                            </Link>
                        </div>
                    </div>

                    <div className="p-3 rounded-lg relative overflow-hidden group bg-white border border-gray-200 text-gray-900">
                        <div className="relative z-10">
                            <h3 className="text-sm font-semibold mb-2">Need direct help?</h3>
                            <p className="text-gray-600 text-sm mb-2">Ask for a call back and a service engineer will phone the customer.</p>
                            <Button
                                variant="ghost"
                                onClick={() => openForm('callback')}
                                className="w-full"
                            >
                                <PhoneCall />
                                Request a Callback
                            </Button>
                        </div>
                        <Wrench className="absolute -right-8 -bottom-8 h-5 w-5 text-indigo-800 opacity-50" />
                    </div>
                </div>
            </div>

            <div className="w-full mt-3 mb-2 text-center">
                <div className="inline-flex items-center gap-2 p-2 bg-blue-50 rounded-full px-3 mb-2">
                    <ShieldCheck className="h-4 w-4 text-blue-600" />
                    <span className="text-xs font-semibold text-blue-700">Unified Forms Center</span>
                </div>
                <h2 className="text-base font-semibold text-gray-900 mb-2">Submit documents effortlessly</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {forms.map((f) => {
                        const Icon = f.icon;
                        const launch = (
                            <span className="mt-auto text-sm font-semibold text-blue-600 flex items-center gap-1 hover:gap-2">
                                Launch Form <ChevronRight className="h-4 w-4" />
                            </span>
                        );
                        return (
                            <div key={f.title} className="bg-white p-3 rounded-lg border border-gray-100 flex flex-col items-center text-center">
                                <div className="flex-shrink-0 text-gray-400">
                                    <Icon className="h-4 w-4" />
                                </div>
                                <h3 className="text-sm font-semibold text-gray-900 mb-2">{f.title}</h3>
                                <p className="text-sm text-gray-500 mb-2 leading-relaxed">{f.desc}</p>
                                {f.href ? (
                                    <Link href={f.href}>{launch}</Link>
                                ) : (
                                    <button onClick={f.onClick}>{launch}</button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <ModalWrapper
                isOpen={!!formKind}
                onClose={() => !saving && setFormKind(null)}
                title={formKind ? KIND_PRESET[formKind].title : ''}
                description={customer ? `For ${customer.customerName}` : undefined}
                size="lg"
            >
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <label className="text-sm font-medium text-gray-700 mb-1 block">Subject *</label>
                        <input
                            value={form.subject}
                            onChange={(e) => setForm({ ...form, subject: e.target.value })}
                            maxLength={200}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="text-sm font-medium text-gray-700 mb-1 block">Details</label>
                        <textarea
                            value={form.description}
                            onChange={(e) => setForm({ ...form, description: e.target.value })}
                            rows={4}
                            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    {warranties.length > 0 && (
                        <div>
                            <label className="text-sm font-medium text-gray-700 mb-1 block">Equipment</label>
                            <select
                                value={form.serialNumber}
                                onChange={(e) => {
                                    const w = warranties.find((x) => x.serialNumber === e.target.value);
                                    if (w) pickEquipment(w);
                                    else setForm({ ...form, productName: '', serialNumber: '' });
                                }}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            >
                                <option value="">Not equipment-specific</option>
                                {warranties.map((w) => (
                                    <option key={w.id} value={w.serialNumber}>
                                        {w.productName} — {w.serialNumber}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label className="text-sm font-medium text-gray-700 mb-1 block">Priority</label>
                            <select
                                value={form.priority}
                                onChange={(e) => setForm({ ...form, priority: e.target.value as SrPriority })}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="critical">Critical</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700 mb-1 block">Preferred date</label>
                            <input
                                type="date"
                                value={form.preferredServiceDate}
                                onChange={(e) => setForm({ ...form, preferredServiceDate: e.target.value })}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700 mb-1 block">Contact phone</label>
                            <input
                                value={form.contactPhone}
                                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                                maxLength={40}
                                placeholder="From the customer if blank"
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                    </div>
                    {formError && <p className="text-sm text-red-600">{formError}</p>}
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            variant="outline"
                            type="button"
                            onClick={() => setFormKind(null)}
                            disabled={saving}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={saving}
                        >
                            {saving ? 'Submitting…' : 'Submit Request'}
                        </Button>
                    </div>
                </form>
            </ModalWrapper>
        </div>
    );
}
