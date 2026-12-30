'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fleetNames, shipmentView } from '@/lib/logistics-view';
import { currencySign } from '@/lib/currency';
import { LogisticsService } from '@/services/logistics.service';
import { ArrowLeft, Search, Package, Truck, MapPin, Calendar, CheckCircle, Clock, AlertTriangle, Download } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { ListSelect } from '@/components/ui/ListSelect';

interface InboundShipment {
  id: string;
  shipmentNo: string;
  poNumber: string;
  supplier: string;
  carrier: string;
  origin: string;
  destination: string;
  expectedDate: string;
  actualDate: string;
  items: number;
  totalQty: number;
  totalValue: number;
  currency?: string;
  status: 'scheduled' | 'in-transit' | 'arrived' | 'unloading' | 'completed' | 'delayed';
  trackingNumber: string;
  containerNo: string;
  priority: 'high' | 'medium' | 'low';
}

const INBOUND_STATUS: Record<string, InboundShipment['status']> = {
  Draft: 'scheduled',
  Confirmed: 'scheduled',
  Dispatched: 'in-transit',
  'In Transit': 'in-transit',
  'Out for Delivery': 'in-transit',
  'Partially Delivered': 'unloading',
  Delivered: 'completed',
  Failed: 'delayed',
};

export default function InboundShippingPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');

  const [inboundShipments, setInboundShipments] = useState<InboundShipment[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [res, vehicles, drivers] = await Promise.all([
          LogisticsService.getShipments(),
          LogisticsService.getVehicles(),
          LogisticsService.getDrivers(),
        ]);
        const fleet = fleetNames(vehicles, drivers);
        const list = Array.isArray(res) ? res : ((res as any)?.data ?? (res as any)?.items ?? []);
        if (cancelled) return;
        // Goods on their way to us: from suppliers, returned by customers or moved between our own stores.
        const incoming = (list as any[]).filter((r) =>
          ['Inbound', 'Supplier Delivery', 'Return', 'Inter-warehouse'].includes(r.shipmentType)
        );
        setInboundShipments(
          incoming.map((r) => {
            const v = shipmentView(r, fleet);
            return {
              id: String(r.id ?? ''),
              shipmentNo: r.shipmentNumber ?? '',
              poNumber: v.orderNumber,
              supplier: v.sender,
              carrier: v.carrier,
              origin: v.origin,
              destination: v.destination,
              expectedDate: v.expectedOn,
              actualDate: v.deliveredOn,
              items: v.itemCount,
              totalQty: v.quantity,
              totalValue: v.value,
              currency: r.currency,
              status: INBOUND_STATUS[r.status] ?? 'scheduled',
              trackingNumber: r.trackingNumber ?? '',
              containerNo: '',
              priority: ({ Urgent: 'high', High: 'high', Low: 'low' } as const)[r.priority as 'High'] ?? 'medium',
            };
          })
        );
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load inbound shipments');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredShipments = inboundShipments.filter(shipment => {
    const matchesSearch = (shipment.shipmentNo ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (shipment.poNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (shipment.supplier ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (shipment.trackingNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || shipment.status === filterStatus;
    const matchesPriority = filterPriority === 'all' || shipment.priority === filterPriority;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700 border-green-200';
      case 'arrived': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'unloading': return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'in-transit': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'delayed': return 'bg-red-100 text-red-700 border-red-200';
      case 'scheduled': return 'bg-gray-100 text-gray-700 border-gray-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle className="w-3 h-3" />;
      case 'arrived': return <Package className="w-3 h-3" />;
      case 'unloading': return <Truck className="w-3 h-3" />;
      case 'in-transit': return <Truck className="w-3 h-3" />;
      case 'delayed': return <AlertTriangle className="w-3 h-3" />;
      case 'scheduled': return <Clock className="w-3 h-3" />;
      default: return null;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-700 border-red-200';
      case 'medium': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'low': return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
          {loadError}
        </div>
      )}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Inbound Shipping</h1>
            <p className="text-sm text-gray-500 mt-1">Track and manage incoming shipments from suppliers</p>
          </div>
        </div>
        <Button onClick={() => exportToCsv('inbound-shipments', filteredShipments)}>
          <Download />
          <span>Export Report</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">In Transit</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {inboundShipments.filter(s => s.status === 'in-transit').length}
              </p>
            </div>
            <Truck className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Arrived</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {inboundShipments.filter(s => s.status === 'arrived' || s.status === 'unloading').length}
              </p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Delayed</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {inboundShipments.filter(s => s.status === 'delayed').length}
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Completed</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {inboundShipments.filter(s => s.status === 'completed').length}
              </p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search shipments..."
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
            <option value="scheduled">Scheduled</option>
            <option value="in-transit">In Transit</option>
            <option value="arrived">Arrived</option>
            <option value="unloading">Unloading</option>
            <option value="delayed">Delayed</option>
            <option value="completed">Completed</option>
          </select>
          <ListSelect list="priority_basic" keepEmpty
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Priorities</option>
          </ListSelect>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Shipment Details</th>
                <th>Supplier</th>
                <th>Route</th>
                <th className="text-center">Items/Qty</th>
                <th className="text-right">Value</th>
                <th>Expected/Actual</th>
                <th className="text-center">Priority</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredShipments.map((shipment) => (
                <tr key={shipment.id}>
                  <td>
                    <div className="font-semibold text-gray-900">{shipment.shipmentNo}</div>
                    <div className="text-xs text-gray-500">PO: {shipment.poNumber}</div>
                    <div className="text-xs text-gray-400 mt-1">
                      <span className="font-mono">{shipment.trackingNumber}</span>
                    </div>
                    <div className="text-xs text-blue-600 mt-1">{shipment.containerNo}</div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">{shipment.supplier}</div>
                    <div className="text-xs text-gray-500">{shipment.carrier}</div>
                  </td>
                  <td>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs text-gray-700">{shipment.origin}</div>
                        <div className="text-xs text-gray-400 my-1">→</div>
                        <div className="text-xs font-semibold text-gray-900">{shipment.destination}</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-center">
                    <div className="font-semibold text-gray-900">{shipment.items} items</div>
                    <div className="text-xs text-gray-500">{(shipment.totalQty ?? 0).toLocaleString()} units</div>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-blue-600">
                      {currencySign(shipment.currency)}{(shipment.totalValue ?? 0).toLocaleString()}
                    </div>
                  </td>
                  <td>
                    <div className="text-xs">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-gray-400" />
                        <span className="text-gray-600">Expected: {shipment.expectedDate}</span>
                      </div>
                      {shipment.actualDate && (
                        <div className="flex items-center gap-1 mt-1">
                          <CheckCircle className="w-3 h-3 text-green-500" />
                          <span className="text-green-600 font-semibold">Actual: {shipment.actualDate}</span>
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(shipment.priority)}`}>
                      {shipment.priority}
                    </span>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(shipment.status)}`}>
                      {getStatusIcon(shipment.status)}
                      {shipment.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredShipments.length === 0 && (
          <div className="text-center py-6">
            <Package className="w-5 h-5 text-gray-400 mb-3" />
            <p className="text-gray-500">No inbound shipments found</p>
          </div>
        )}
      </div>
    </div>
  );
}
