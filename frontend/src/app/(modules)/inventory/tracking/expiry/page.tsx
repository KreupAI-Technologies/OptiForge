'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, AlertTriangle, Calendar, Package, Clock, CheckCircle, XCircle } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';

interface ExpiryItem {
  id: string;
  itemCode: string;
  itemName: string;
  batchNumber: string;
  quantity: number;
  uom: string;
  manufacturedDate: string;
  expiryDate: string;
  daysToExpiry: number;
  location: string;
  supplier: string;
  category: string;
  status: 'expired' | 'critical' | 'warning' | 'good';
}

export default function ExpiryTrackingPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [expiryItems, setExpiryItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await inventoryService.getExpiringBatches();
        const mapped = raw.map((b: any, idx: number) => {
          const days = Number(b.daysToExpiry ?? 0);
          const status: ExpiryItem['status'] =
            b.isExpired || days < 0 ? 'expired' : days < 30 ? 'critical' : days < 120 ? 'warning' : 'good';
          return {
            id: b.id ?? String(idx),
            itemCode: b.itemCode ?? '',
            itemName: b.itemName ?? '',
            batchNumber: b.batchNumber ?? '',
            quantity: Number(b.availableQuantity ?? b.initialQuantity ?? 0),
            uom: b.uom ?? '',
            manufacturedDate: b.manufacturingDate ?? '',
            expiryDate: b.expiryDate ?? '',
            daysToExpiry: days,
            location: b.warehouseName ?? b.locationName ?? '',
            supplier: b.supplierName ?? '',
            category: b.itemCategory ?? '',
            status,
          };
        });
        if (!cancelled) setExpiryItems(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load expiring batches');
          setExpiryItems([]);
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

  const filteredItems = expiryItems.filter(item => {
    const matchesSearch = (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.batchNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || item.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'expired': return 'bg-red-100 text-red-700 border-red-200';
      case 'critical': return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'warning': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'good': return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'expired': return <XCircle className="w-4 h-4" />;
      case 'critical': return <AlertTriangle className="w-4 h-4" />;
      case 'warning': return <Clock className="w-4 h-4" />;
      case 'good': return <CheckCircle className="w-4 h-4" />;
      default: return null;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'expired': return 'Expired';
      case 'critical': return 'Critical (< 30 days)';
      case 'warning': return 'Warning (< 120 days)';
      case 'good': return 'Good';
      default: return status;
    }
  };

  const getDaysText = (days: number) => {
    if (days < 0) return `Expired ${Math.abs(days)} days ago`;
    if (days === 0) return 'Expires today';
    return `${days} days remaining`;
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Expiry Tracking</h1>
            <p className="text-sm text-gray-500 mt-1">Monitor and manage items approaching expiration</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Expired</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {expiryItems.filter(i => i.status === 'expired').length}
              </p>
            </div>
            <XCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Critical</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {expiryItems.filter(i => i.status === 'critical').length}
              </p>
              <p className="text-xs text-gray-600 mt-1">&lt; 30 days</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Warning</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {expiryItems.filter(i => i.status === 'warning').length}
              </p>
              <p className="text-xs text-gray-600 mt-1">&lt; 120 days</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Good</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {expiryItems.filter(i => i.status === 'good').length}
              </p>
              <p className="text-xs text-gray-600 mt-1">&gt; 120 days</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by item code, name, or batch..."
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
            <option value="expired">Expired</option>
            <option value="critical">Critical (&lt; 30 days)</option>
            <option value="warning">Warning (&lt; 120 days)</option>
            <option value="good">Good (&gt; 120 days)</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Batch Number</th>
                <th className="text-right">Quantity</th>
                <th>Manufactured</th>
                <th>Expiry Date</th>
                <th>Days to Expiry</th>
                <th>Location</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="font-semibold text-gray-900">{item.itemCode}</div>
                    <div className="text-xs text-gray-500">{item.itemName}</div>
                    <div className="text-xs text-gray-400 mt-1">{item.category}</div>
                  </td>
                  <td className="font-mono font-semibold text-gray-900">{item.batchNumber}</td>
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
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      {item.expiryDate}
                    </div>
                  </td>
                  <td>
                    <div className={`font-semibold ${
                      item.daysToExpiry < 0 ? 'text-red-600' :
                      item.daysToExpiry < 30 ? 'text-orange-600' :
                      item.daysToExpiry < 120 ? 'text-yellow-600' :
                      'text-green-600'
                    }`}>
                      {getDaysText(item.daysToExpiry)}
                    </div>
                  </td>
                  <td className="text-gray-700">
                    <div className="flex items-center gap-1">
                      <Package className="w-3 h-3 text-gray-400" />
                      {item.location}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(item.status)}`}>
                      {getStatusIcon(item.status)}
                      {getStatusLabel(item.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredItems.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No items found matching your criteria</p>
          </div>
        )}
      </div>

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Expiry Management Guidelines:</h3>
        <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>Items marked as <strong>Expired</strong> should be quarantined and disposed per regulations</li>
          <li>Items with <strong>Critical</strong> status (&lt; 30 days) require immediate action or usage planning</li>
          <li>Items with <strong>Warning</strong> status (&lt; 120 days) should be prioritized for consumption</li>
          <li>Regular audits ensure compliance with safety and quality standards</li>
          <li>Coordinate with procurement to prevent over-stocking of time-sensitive materials</li>
        </ul>
      </div>
    </div>
  );
}
