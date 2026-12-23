'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { inventoryService } from '@/services/InventoryService';
import { exportToCsv } from '@/lib/export';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/services/warehouse-task.service';
import {
    ArrowLeft,
    Search,
    TrendingUp,
    AlertTriangle,
    CheckCircle,
    XCircle,
    TrendingDown,
    Calendar,
    Plus,
    ShoppingCart,
    Filter,
    Download
} from 'lucide-react';

interface ReplenishmentSuggestion {
    id: string;
    itemCode: string;
    itemName: string;
    currentStock: number;
    minLevel: number;
    maxLevel: number;
    reorderPoint: number;
    suggestedQty: number;
    uom: string;
    location: string;
    supplier: string;
    leadTime: number;
    avgConsumption: number;
    status: 'critical' | 'warning' | 'normal';
    lastRestockDate: string;
}

const ReplenishmentSuggestionsPage = () => {
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    // GET /inventory/reorder/suggestions -> reorder suggestions.
    const [suggestions, setSuggestions] = useState<ReplenishmentSuggestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const { toast } = useToast();
    const [requested, setRequested] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);

    /** Raises a purchase requisition for each suggestion (procurement turns it into a PO). */
    const handleCreateRequisitions = async (items: ReplenishmentSuggestion[]) => {
        const todo = items.filter((i) => !requested[i.id] && i.suggestedQty > 0);
        if (!todo.length) {
            toast({ title: 'Nothing to requisition', description: 'Every listed suggestion already has a requisition.' });
            return;
        }
        if (todo.length > 1 && !window.confirm(`Raise ${todo.length} purchase requisitions?`)) return;
        setBusy(true);
        let ok = 0;
        for (const item of todo) {
            try {
                const { prId } = await inventoryService.createPurchaseRequisition(item.id, item.suggestedQty);
                setRequested((r) => ({ ...r, [item.id]: prId }));
                ok++;
            } catch (err) {
                toast({ title: `No requisition for ${item.itemCode}`, description: apiErrorMessage(err), variant: 'destructive' });
            }
        }
        setBusy(false);
        if (ok) toast({ title: `${ok} purchase requisition(s) raised`, description: 'Procurement converts them into purchase orders.', variant: 'success' });
    };

    const handleExport = () =>
        exportToCsv('replenishment-suggestions', filteredSuggestions.map((i) => ({
            itemCode: i.itemCode,
            itemName: i.itemName,
            currentStock: i.currentStock,
            reorderPoint: i.reorderPoint,
            suggestedQty: i.suggestedQty,
            uom: i.uom,
            location: i.location,
            supplier: i.supplier,
            leadTimeDays: i.leadTime,
            avgDailyConsumption: i.avgConsumption,
            status: i.status,
            requisition: requested[i.id] ?? '',
        })));

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const raw = (await inventoryService.getReorderSuggestions()) as any[];
                const statusFor = (priority: string, currentStock: number, reorderPoint: number): ReplenishmentSuggestion['status'] => {
                    if (priority === 'high' || currentStock <= reorderPoint * 0.5) return 'critical';
                    if (priority === 'medium' || currentStock <= reorderPoint) return 'warning';
                    return 'normal';
                };
                const mapped: ReplenishmentSuggestion[] = (raw || []).map((s: any, i: number) => {
                    const currentStock = Number(s.currentStock ?? 0);
                    const reorderPoint = Number(s.reorderPoint ?? 0);
                    const suggestedQty = Number(s.suggestedQuantity ?? s.eoqQuantity ?? 0);
                    return {
                        id: String(s.id ?? i),
                        itemCode: s.itemCode ?? '',
                        itemName: s.itemName ?? '',
                        currentStock,
                        minLevel: reorderPoint,
                        maxLevel: reorderPoint + suggestedQty,
                        reorderPoint,
                        suggestedQty,
                        uom: s.uom ?? '',
                        location: s.locationName ?? s.warehouseName ?? '',
                        supplier: s.vendorName ?? '',
                        leadTime: Number(s.leadTimeDays ?? 0),
                        avgConsumption: Number(s.averageDailyDemand ?? 0),
                        status: statusFor(String(s.priority ?? ''), currentStock, reorderPoint),
                        lastRestockDate: s.lastRestockDate ?? '',
                    };
                });
                if (!cancelled) setSuggestions(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load suggestions');
                    setSuggestions([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, []);

    const filteredSuggestions = suggestions.filter(item => {
        const matchesSearch =
            (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (item.supplier ?? '').toLowerCase().includes(searchQuery.toLowerCase());

        const matchesStatus = statusFilter === 'all' || item.status === statusFilter;

        return matchesSearch && matchesStatus;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'critical': return 'bg-red-100 text-red-800 border-red-200';
            case 'warning': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'normal': return 'bg-green-100 text-green-800 border-green-200';
            default: return 'bg-gray-100 text-gray-800 border-gray-200';
        }
    };


    return (
        <div className="w-full h-full p-3 space-y-2">
            {loadError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {loadError}
                </div>
            )}
            {isLoading && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                    Loading suggestions…
                </div>
            )}
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                <div>
                    <button
                        onClick={() => router.back()}
                        className="flex items-center text-gray-600 hover:text-gray-900 mb-2 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-1" />
                        Back to Replenishment
                    </button>
                    <h1 className="text-xl font-semibold text-gray-900">Replenishment Suggestions</h1>
                    <p className="text-gray-600">AI-driven stock replenishment recommendations based on consumption patterns</p>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" onClick={handleExport}>
                        <Download />
                        Export
                    </Button>
                    <Button
                        onClick={() => handleCreateRequisitions(filteredSuggestions)}
                        disabled={busy || filteredSuggestions.length === 0}
                        title="Raise a purchase requisition for each listed suggestion"
                    >
                        <ShoppingCart />
                        Create Requisitions
                    </Button>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-3 rounded-lg border border-gray-200 flex flex-col md:flex-row gap-2 items-center justify-between">
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                        type="text"
                        placeholder="Search items, codes, or suppliers..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                </div>

                <div className="flex gap-3 w-full md:w-auto">
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-500" />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="critical">Critical</option>
                            <option value="warning">Warning</option>
                            <option value="normal">Normal</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <DataGrid search={false} emptyText={null}>
                        <thead>
                            <tr>
                                <th>
                                    Item Details
                                </th>
                                <th>
                                    Stock Status
                                </th>
                                <th>
                                    Suggested Qty
                                </th>
                                <th>
                                    Supplier info
                                </th>
                                <th>
                                    Status
                                </th>
                                <th className="text-right">
                                    Action
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredSuggestions.map((item) => (
                                <tr key={item.id}>
                                    <td>
                                        <div className="flex flex-col">
                                            <span className="font-medium text-gray-900">{item.itemName}</span>
                                            <span className="text-xs text-gray-500 text-nowrap">{item.itemCode}</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-xs">
                                                <span className="text-gray-500">Current:</span>
                                                <span className="font-medium">{item.currentStock} {item.uom}</span>
                                            </div>
                                            <div className="flex justify-between text-xs">
                                                <span className="text-gray-500">Reorder Pt:</span>
                                                <span className="font-medium">{item.reorderPoint} {item.uom}</span>
                                            </div>
                                            <div className="w-24 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${item.status === 'critical' ? 'bg-red-500' : 'bg-yellow-500'}`}
                                                    style={{ width: `${(item.currentStock / item.maxLevel) * 100}%` }}
                                                />
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <span className="text-base font-semibold text-blue-600 bg-blue-50 px-3 py-1 rounded-lg border border-blue-100">
                                                {item.suggestedQty}
                                            </span>
                                            <span className="text-gray-500">{item.uom}</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex flex-col">
                                            <span className="font-medium text-gray-900">{item.supplier}</span>
                                            <span className="text-xs text-gray-500">Lead Time: {item.leadTime} days</span>
                                        </div>
                                    </td>
                                    <td>
                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(item.status)}`}>
                                            {item.status === 'critical' && <AlertTriangle className="w-3 h-3 mr-1" />}
                                            {(item.status ?? '').charAt(0).toUpperCase() + (item.status ?? '').slice(1)}
                                        </span>
                                    </td>
                                    <td className="text-right">
                                        {requested[item.id] ? (
                                            <span className="text-xs text-green-700">Requisition raised</span>
                                        ) : (
                                            <button
                                                onClick={() => handleCreateRequisitions([item])}
                                                disabled={busy}
                                                className="text-blue-600 hover:text-blue-800 font-medium hover:underline"
                                            >
                                                Create Requisition
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>

                {filteredSuggestions.length === 0 && (
                    <div className="p-3 text-center text-gray-500">
                        <p>No replenishment suggestions found.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ReplenishmentSuggestionsPage;
