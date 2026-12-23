'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useRef } from 'react';
import {
    FileText,
    Search,
    Plus,
    Filter,
    DollarSign,
    Clock,
    CheckCircle2,
    XCircle,
    ChevronRight,
    MoreVertical,
    Download,
    Eye,
    Edit,
    Truck,
    Package,
    MapPin,
    Calendar,
    Send,
    AlertCircle,
    TrendingUp
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { LogisticsService } from '@/services/logistics.service';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { FREIGHT_CHARGE_FIELDS } from '@/components/logistics/record-fields';
interface FreightQuote {
    id: string;
    customer: string;
    origin: string;
    destination: string;
    weight: string;
    mode: string;
    requestDate: string;
    validUntil: string;
    amount: number;
    status: string;
    carrier: string;
    transitTime: string;
    rejectionReason?: string;
}

export default function FreightQuotesPage() {
    const [filter, setFilter] = useState('all');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
    const [searchQuery, setSearchQuery] = useState('');

    const [quotes, setQuotes] = useState<FreightQuote[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const raw = (await LogisticsService.getFreightCharges()) as any[];
                const list = Array.isArray(raw) ? raw : [];
                const mapped: FreightQuote[] = list.map((r, idx) => ({
                    id: r?.id ?? r?.quoteId ?? r?.chargeId ?? `QUO-${idx + 1}`,
                    customer: r?.customer ?? r?.customerName ?? '',
                    origin: r?.origin ?? '',
                    destination: r?.destination ?? '',
                    weight: r?.weight ?? '',
                    mode: r?.mode ?? '',
                    requestDate: r?.requestDate ?? '',
                    validUntil: r?.validUntil ?? '',
                    amount: Number(r?.amount ?? r?.totalAmount ?? 0),
                    status: r?.isApproved ? 'Approved' : (r?.status ?? 'Pending'),
                    carrier: r?.carrier ?? '',
                    transitTime: r?.transitTime ?? '',
                    rejectionReason: r?.rejectionReason ?? undefined,
                }));
                mapped.forEach((m: object, i: number) => rawOf.current.set(m, list[i] as unknown as Record<string, unknown>));
                if (!cancelled) setQuotes(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load freight quotes');
                    setQuotes([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    const quoteStats = {
        total: quotes.length,
        pending: quotes.filter(q => q.status === 'Pending').length,
        approved: quotes.filter(q => q.status === 'Approved').length,
        rejected: quotes.filter(q => q.status === 'Rejected').length,
        totalValue: quotes.reduce((sum, q) => sum + (Number(q.amount) || 0), 0),
        avgResponseTime: '—',
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Pending': return 'bg-yellow-50 text-yellow-600 border-yellow-200';
            case 'Approved': return 'bg-green-50 text-green-600 border-green-200';
            case 'Rejected': return 'bg-red-50 text-red-600 border-red-200';
            case 'Expired': return 'bg-gray-50 text-gray-600 border-gray-200';
            default: return 'bg-gray-50 text-gray-600 border-gray-200';
        }
    };

    const getModeIcon = (mode: string) => {
        switch (mode) {
            case 'Road': return <Truck className="w-4 h-4" />;
            case 'Air': return <Send className="w-4 h-4" />;
            case 'Sea': return <Package className="w-4 h-4" />;
            default: return <Package className="w-4 h-4" />;
        }
    };

    const approve = async (id: string) => {
        setLoadError(null);
        try {
            await LogisticsService.recordAction('freight-charges', id, 'approve');
            setReloadKey((k) => k + 1);
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Could not approve the quote');
        }
    };

    const filteredQuotes = quotes.filter(quote => {
        if (filter === 'all') return true;
        if (filter === 'pending') return quote.status === 'Pending';
        if (filter === 'approved') return quote.status === 'Approved';
        if (filter === 'rejected') return quote.status === 'Rejected';
        return true;
    });

    return (
        <div className="p-3 space-y-2 text-sm font-medium">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                        Freight Quotes
                    </h1>
                    <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
                        Request and manage freight quotations
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={() => exportToCsv('freight-quotes', filteredQuotes)}>
                        <Download /> Export
                    </Button>
                    <Button onClick={() => setDialog({ mode: 'create' })}>
                        <Plus /> Request Quote
                    </Button>
                </div>
            </div>

            {isLoading && (
                <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                    Loading freight quotes…
                </div>
            )}
            {loadError && !isLoading && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    {loadError}
                </div>
            )}

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-gray-400">Total Quotes</p>
                            <p className="text-xl font-semibold text-gray-900 mt-1 italic">{quoteStats.total}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <FileText className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-yellow-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-yellow-600">Pending</p>
                            <p className="text-xl font-semibold text-yellow-600 mt-1 italic">{quoteStats.pending}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <Clock className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-green-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-green-600">Approved</p>
                            <p className="text-xl font-semibold text-green-600 mt-1 italic">{quoteStats.approved}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <CheckCircle2 className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-red-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-red-600">Rejected</p>
                            <p className="text-xl font-semibold text-red-600 mt-1 italic">{quoteStats.rejected}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <XCircle className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-blue-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-blue-600">Avg Response</p>
                            <p className="text-xl font-semibold text-blue-600 mt-1 italic">{quoteStats.avgResponseTime}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <TrendingUp className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-gray-900 p-3 rounded-lg text-white">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-gray-500">Total Value</p>
                            <p className="text-xl font-semibold text-white mt-1 italic">
                                ${((Number(quoteStats.totalValue) || 0) / 1000000).toFixed(2)}M
                            </p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <DollarSign className="h-4 w-4" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Filters & Search */}
            <div className="bg-white rounded-lg border border-gray-100 p-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                        {['all', 'pending', 'approved', 'rejected'].map((f) => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors ${filter === f
                                        ? 'bg-orange-600 text-white'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                    }`}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search quotes..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                </div>
            </div>

            {/* Quotes Table */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <DataGrid search={false}>
                        <thead className="font-semibold text-gray-400">
                            <tr>
                                <th>Quote ID</th>
                                <th>Customer</th>
                                <th>Route</th>
                                <th className="text-center">Mode</th>
                                <th className="text-center">Weight</th>
                                <th className="text-center">Amount</th>
                                <th className="text-center">Valid Until</th>
                                <th className="text-center">Status</th>
                                <th className="text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredQuotes.map((quote) => (
                                <tr key={quote.id} className="group cursor-pointer">
                                    <td>
                                        <span className="font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">
                                            {quote.id}
                                        </span>
                                    </td>
                                    <td>
                                        <div>
                                            <span className="font-semibold text-gray-900">{quote.customer}</span>
                                            <p className="text-xs text-gray-400">{quote.carrier}</p>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="text-xs">
                                            <p className="text-gray-600 font-semibold flex items-center gap-1">
                                                <MapPin className="w-3 h-3" /> {quote.origin}
                                            </p>
                                            <p className="text-gray-400 flex items-center gap-1 mt-0.5">
                                                <ChevronRight className="w-3 h-3" /> {quote.destination}
                                            </p>
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <div className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 rounded text-gray-600">
                                            {getModeIcon(quote.mode)}
                                            <span className="text-xs font-semibold">{quote.mode}</span>
                                        </div>
                                    </td>
                                    <td className="text-center text-gray-600 font-semibold">
                                        {quote.weight}
                                    </td>
                                    <td className="text-center">
                                        <span className="font-semibold text-gray-900">${(quote.amount ?? 0).toLocaleString()}</span>
                                        <p className="text-xs text-gray-400">{quote.transitTime}</p>
                                    </td>
                                    <td className="text-center text-gray-600">
                                        {quote.validUntil}
                                    </td>
                                    <td className="text-center">
                                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase border ${getStatusColor(quote.status)}`}>
                                            {quote.status}
                                        </span>
                                    </td>
                                    <td className="text-right">
                                        <div className="flex items-center gap-2 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button variant="ghost" size="icon" onClick={() => setDialog({ mode: 'view', record: rawOf.current.get(quote) })} className="h-7 w-7">
                                                <Eye />
                                            </Button>
                                            <Button variant="ghost" size="icon" onClick={() => setDialog({ mode: 'edit', record: rawOf.current.get(quote) })} className="h-7 w-7">
                                                <Edit />
                                            </Button>
                                            {quote.status === 'Pending' && (
                                                <Button variant="ghost" size="icon" onClick={() => approve(quote.id)} className="h-7 w-7">
                                                    <CheckCircle2 />
                                                </Button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-100 flex items-start gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <Clock className="h-4 w-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-yellow-800 mb-1">Pending Review</h4>
                        <p className="text-xs text-yellow-700">
                            {quotes.filter((q) => q.status === 'Pending').length} quotes are waiting for approval.
                        </p>
                        <button onClick={() => setFilter('pending')} className="mt-2 text-xs font-semibold text-yellow-800 flex items-center gap-1 hover:text-yellow-900 capitalize">
                            Review Pending <ChevronRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>

                <div className="bg-orange-50 p-3 rounded-lg border border-orange-100 flex items-start gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <AlertCircle className="h-4 w-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-orange-800 mb-1">Expiring Soon</h4>
                        <p className="text-xs text-orange-700">
                            Quotes past their validity date should be re-quoted before approval.
                        </p>
                    </div>
                </div>
            </div>
          <RecordDialogHost
        state={dialog}
        setState={setDialog}
        onSaved={() => setReloadKey((k) => k + 1)}
        resource="freight-charges"
        noun="Freight quote"
        fields={FREIGHT_CHARGE_FIELDS}
      />
    </div>
    );
}
