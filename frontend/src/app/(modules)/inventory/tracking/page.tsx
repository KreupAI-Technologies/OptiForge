'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Search, Filter, Clock, AlertTriangle, ArrowRight, Truck, BarChart2 } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';
import { useRouter } from 'next/navigation';

interface TrackingItem {
    id: string;
    sku: string;
    name: string;
    batchNumber: string;
    location: string;
    quantity: number;
    status: 'In Stock' | 'Low Stock' | 'In Transit' | 'Expired';
    expiryDate: string;
    lastMovement: string;
}

export default function InventoryTrackingPage() {
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [items, setItems] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Tracking view shows batch-tracked stock (batch number, location, expiry,
    // movement) so it is wired to the batch-numbers endpoint.
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const raw = await inventoryService.getBatchNumbers();
                const mapped = raw.map((b: any, idx: number) => {
                    const qty = Number(b.availableQuantity ?? b.initialQuantity ?? 0);
                    let status: TrackingItem['status'] = 'In Stock';
                    if (b.isExpired || b.status === 'Expired') status = 'Expired';
                    else if (b.status === 'Quarantine' || b.status === 'Recalled') status = 'In Transit';
                    else if (qty <= 0) status = 'Low Stock';
                    return {
                        id: b.id ?? String(idx),
                        sku: b.itemCode ?? '',
                        name: b.itemName ?? '',
                        batchNumber: b.batchNumber ?? '',
                        location: b.warehouseName ?? b.locationName ?? '',
                        quantity: qty,
                        status,
                        expiryDate: b.expiryDate ?? '',
                        lastMovement: b.updatedAt ?? b.receiptDate ?? b.createdAt ?? '',
                    };
                });
                if (!cancelled) setItems(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load tracking items');
                    setItems([]);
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

    const filteredItems = items.filter(item => {
        const matchesSearch = (item.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (item.sku ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'In Stock': return 'bg-green-500/20 text-green-400';
            case 'Low Stock': return 'bg-yellow-500/20 text-yellow-400';
            case 'In Transit': return 'bg-blue-500/20 text-blue-400';
            case 'Expired': return 'bg-red-500/20 text-red-400';
            default: return 'bg-gray-500/20 text-gray-400';
        }
    };

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-3">

                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            Inventory Tracking
                        </h1>
                        <p className="text-gray-400 mt-1">Real-time tracking of stock movements, locations, and status.</p>
                    </div>
                    <div className="flex gap-3">
                        <Button variant="outline" onClick={() => router.push('/inventory/movements/reports')}>
                            <BarChart2 />
                            Reports
                        </Button>
                        <Button onClick={() => router.push('/inventory/movements/add')}>
                            <Truck />
                            Record Movement
                        </Button>
                    </div>
                </div>

                {/* Filters */}
                <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search by name, SKU, or batch..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-400" />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="In Stock">In Stock</option>
                            <option value="Low Stock">Low Stock</option>
                            <option value="In Transit">In Transit</option>
                            <option value="Expired">Expired</option>
                        </select>
                    </div>
                </div>

                {/* Items Table */}
                <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
                    <div className="overflow-x-auto">
                        <DataGrid search={false}>
                            <thead>
                                <tr>
                                    <th>Item Details</th>
                                    <th>Batch & Location</th>
                                    <th className="text-right">Quantity</th>
                                    <th className="text-center">Status</th>
                                    <th>Last Movement</th>
                                    <th className="text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredItems.map((item) => (
                                    <tr key={item.id} className="hover:bg-gray-700/50">
                                        <td>
                                            <div className="flex items-center gap-3">
                                                <div>
                                                    <div className="font-medium text-white">{item.name}</div>
                                                    <div className="text-xs text-gray-400 font-mono">{item.sku}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <div className="text-gray-300">{item.location}</div>
                                            <div className="text-xs text-gray-500 font-mono">Batch: {item.batchNumber}</div>
                                        </td>
                                        <td className="text-right font-mono text-white">
                                            {item.quantity}
                                        </td>
                                        <td className="text-center">
                                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(item.status)}`}>
                                                {item.status}
                                            </span>
                                        </td>
                                        <td className="text-gray-400">
                                            <div className="flex items-center gap-2">
                                                <Clock className="w-3 h-3" />
                                                {item.lastMovement}
                                            </div>
                                        </td>
                                        <td className="text-center">
                                            <button onClick={() => router.push('/inventory/tracking/batch')} aria-label={`Open batch ${item.batchNumber}`} className="text-blue-400 hover:text-blue-300">
                                                <ArrowRight className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataGrid>
                    </div>
                </div>
            </div>
        </div>
    );
}
