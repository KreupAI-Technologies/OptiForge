'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, Package, MapPin, Calendar, AlertTriangle, CheckCircle, Layers } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';

interface BatchItem {
  id: string;
  batchNumber: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom: string;
  manufacturedDate: string;
  expiryDate: string;
  supplier: string;
  location: string;
  status: 'active' | 'quarantine' | 'expired' | 'depleted';
  purchaseOrder: string;
  receivedDate: string;
}

export default function BatchTrackingPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [batchItems, setBatchItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await inventoryService.getBatchNumbers();
        const statusMap: Record<string, BatchItem['status']> = {
          Active: 'active',
          Approved: 'active',
          Quarantine: 'quarantine',
          Rejected: 'quarantine',
          Recalled: 'quarantine',
          Expired: 'expired',
          Consumed: 'depleted',
          Closed: 'depleted',
        };
        const mapped = raw.map((b: any, idx: number) => ({
          id: b.id ?? String(idx),
          batchNumber: b.batchNumber ?? '',
          itemCode: b.itemCode ?? '',
          itemName: b.itemName ?? '',
          quantity: Number(b.availableQuantity ?? b.initialQuantity ?? 0),
          uom: b.uom ?? '',
          manufacturedDate: b.manufacturingDate ?? '',
          expiryDate: b.expiryDate ?? 'N/A',
          supplier: b.supplierName ?? '',
          location: b.warehouseName ?? b.locationName ?? 'N/A',
          status: statusMap[b.status] ?? 'active',
          purchaseOrder: b.purchaseOrderNumber ?? '',
          receivedDate: b.receiptDate ?? '',
        }));
        if (!cancelled) setBatchItems(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load batches');
          setBatchItems([]);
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

  const filteredItems = batchItems.filter(item => {
    const matchesSearch = (item.batchNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || item.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700';
      case 'quarantine': return 'bg-yellow-100 text-yellow-700';
      case 'expired': return 'bg-red-100 text-red-700';
      case 'depleted': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active': return <CheckCircle className="w-4 h-4" />;
      case 'expired': return <AlertTriangle className="w-4 h-4" />;
      default: return null;
    }
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Batch/Lot Tracking</h1>
            <p className="text-sm text-gray-500 mt-1">Track inventory by batch and lot numbers</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Batches</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{batchItems.length}</p>
            </div>
            <Layers className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {batchItems.filter(i => i.status === 'active').length}
              </p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Quarantine</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {batchItems.filter(i => i.status === 'quarantine').length}
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Expired</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {batchItems.filter(i => i.status === 'expired').length}
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by batch number or item..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="quarantine">Quarantine</option>
            <option value="expired">Expired</option>
            <option value="depleted">Depleted</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Batch Number</th>
                <th>Item</th>
                <th className="text-right">Quantity</th>
                <th>Manufactured</th>
                <th>Expiry</th>
                <th>Supplier</th>
                <th>Location</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td className="font-mono font-semibold text-gray-900">{item.batchNumber}</td>
                  <td>
                    <div className="font-semibold text-gray-900">{item.itemCode}</div>
                    <div className="text-xs text-gray-500">{item.itemName}</div>
                  </td>
                  <td className="text-gray-900 text-right font-semibold">
                    {item.quantity} {item.uom}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      {item.manufacturedDate}
                    </div>
                  </td>
                  <td className="text-gray-600">
                    {item.expiryDate !== 'N/A' ? (
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-gray-400" />
                        {item.expiryDate}
                      </div>
                    ) : (
                      <span className="text-gray-400">N/A</span>
                    )}
                  </td>
                  <td className="text-gray-700">{item.supplier}</td>
                  <td>
                    {item.location !== 'N/A' ? (
                      <div className="flex items-center gap-1 text-gray-700">
                        <MapPin className="w-3 h-3 text-gray-400" />
                        {item.location}
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">N/A</span>
                    )}
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(item.status)}`}>
                      {getStatusIcon(item.status)}
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredItems.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No batches found matching your criteria</p>
          </div>
        )}
      </div>
    </div>
  );
}
