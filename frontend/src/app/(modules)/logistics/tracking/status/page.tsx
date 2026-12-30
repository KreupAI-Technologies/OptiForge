'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, Package, Truck, CheckCircle, Clock, AlertTriangle, XCircle, Filter, TrendingUp, AlertCircle } from 'lucide-react';
import { fleetNames, shipmentView } from '@/lib/logistics-view';
import { LogisticsService } from '@/services/logistics.service';
import { readable } from '@/lib/readable';
import { ListSelect } from '@/components/ui/ListSelect';

interface ShipmentStatus {
  id: string;
  shipmentNo: string;
  trackingNumber: string;
  orderNo: string;
  customer: string;
  origin: string;
  destination: string;
  status: 'pending' | 'picked-up' | 'in-transit' | 'out-for-delivery' | 'delivered' | 'delayed' | 'failed' | 'returned';
  priority: 'express' | 'standard' | 'economy';
  shipmentDate: string;
  expectedDelivery: string;
  actualDelivery: string;
  items: number;
  weight: number;
  carrier: string;
  lastUpdate: string;
  currentLocation: string;
}

export default function TrackingStatusPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const [shipments, setShipments] = useState<ShipmentStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend returns the sales Shipment ORM shape; map defensively to the
        // page's ShipmentStatus model.
        const [res, vehicles, drivers] = await Promise.all([
          LogisticsService.getShipments(),
          LogisticsService.getVehicles(),
          LogisticsService.getDrivers(),
        ]);
        const fleet = fleetNames(vehicles, drivers);
        const statusMap: Record<string, ShipmentStatus['status']> = {
          Draft: 'pending', Confirmed: 'pending', Failed: 'failed',
          'Partially Delivered': 'out-for-delivery', Dispatched: 'picked-up',
          'In Transit': 'in-transit', 'Out for Delivery': 'out-for-delivery',
          Delivered: 'delivered', Cancelled: 'failed', Returned: 'returned',
        };
        const priorityMap: Record<string, ShipmentStatus['priority']> = {
          Urgent: 'express', High: 'express', Normal: 'standard', Low: 'economy',
        };
        const mapped: ShipmentStatus[] = res.map((s) => {
          const v = shipmentView(s, fleet);
          return {
            id: String(s.id ?? ''),
            shipmentNo: s.shipmentNumber ?? '',
            trackingNumber: s.trackingNumber ?? '',
            orderNo: v.orderNumber,
            customer: v.receiver,
            origin: v.origin,
            destination: v.destination,
            status: statusMap[s.status] ?? 'pending',
            priority: priorityMap[s.priority] ?? 'standard',
            shipmentDate: v.shippedOn,
            expectedDelivery: v.expectedOn,
            actualDelivery: v.deliveredOn,
            items: v.itemCount,
            weight: Number(s.totalWeight ?? 0),
            carrier: v.carrier,
            lastUpdate: s.updatedAt ?? '',
            currentLocation: s.status === 'Delivered' ? v.destination : v.deliveredOn || v.shippedOn ? '' : v.origin,
          };
        });
        if (!cancelled) setShipments(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load shipment statuses');
          setShipments([]);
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


  const statusStats = {
    total: shipments.length,
    pending: shipments.filter(s => s.status === 'pending').length,
    pickedUp: shipments.filter(s => s.status === 'picked-up').length,
    inTransit: shipments.filter(s => s.status === 'in-transit').length,
    outForDelivery: shipments.filter(s => s.status === 'out-for-delivery').length,
    delivered: shipments.filter(s => s.status === 'delivered').length,
    delayed: shipments.filter(s => s.status === 'delayed').length,
    failed: shipments.filter(s => s.status === 'failed').length,
    returned: shipments.filter(s => s.status === 'returned').length
  };

  const filteredShipments = shipments.filter(shipment => {
    const matchesSearch =
      (shipment.shipmentNo ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (shipment.trackingNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (shipment.customer ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (shipment.orderNo ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || shipment.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || shipment.priority === priorityFilter;

    return matchesSearch && matchesStatus && matchesPriority;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'delivered': return 'bg-green-100 text-green-700 border-green-200';
      case 'in-transit': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'out-for-delivery': return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'picked-up': return 'bg-cyan-100 text-cyan-700 border-cyan-200';
      case 'delayed': return 'bg-red-100 text-red-700 border-red-200';
      case 'failed': return 'bg-red-100 text-red-700 border-red-200';
      case 'pending': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'returned': return 'bg-orange-100 text-orange-700 border-orange-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'express': return 'bg-red-50 text-red-700 border-red-200';
      case 'standard': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'economy': return 'bg-gray-50 text-gray-700 border-gray-200';
      default: return 'bg-gray-50 text-gray-700 border-gray-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'delivered': return <CheckCircle className="w-4 h-4" />;
      case 'in-transit': return <Truck className="w-4 h-4" />;
      case 'out-for-delivery': return <TrendingUp className="w-4 h-4" />;
      case 'picked-up': return <Package className="w-4 h-4" />;
      case 'delayed': return <AlertTriangle className="w-4 h-4" />;
      case 'failed': return <XCircle className="w-4 h-4" />;
      case 'pending': return <Clock className="w-4 h-4" />;
      case 'returned': return <ArrowLeft className="w-4 h-4" />;
      default: return <Package className="w-4 h-4" />;
    }
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Shipment Status Tracking</h1>
          <p className="text-sm text-gray-500 mt-1">Monitor all shipment statuses in real-time</p>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading shipment statuses…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && shipments.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No shipments found.
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <Package className="w-5 h-5" />
            <span className="text-xl font-semibold">{statusStats.total}</span>
          </div>
          <p className="text-sm font-medium">Total Shipments</p>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-5 h-5" />
            <span className="text-xl font-semibold">{statusStats.delivered}</span>
          </div>
          <p className="text-sm font-medium">Delivered</p>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <Truck className="w-5 h-5" />
            <span className="text-xl font-semibold">{statusStats.inTransit}</span>
          </div>
          <p className="text-sm font-medium">In Transit</p>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="w-5 h-5" />
            <span className="text-xl font-semibold">{statusStats.outForDelivery}</span>
          </div>
          <p className="text-sm font-medium">Out for Delivery</p>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="w-5 h-5" />
            <span className="text-xl font-semibold">{statusStats.delayed + statusStats.failed}</span>
          </div>
          <p className="text-sm font-medium">Issues</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by shipment no, tracking number, customer, or order no..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <div className="flex gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="picked-up">Picked Up</option>
              <option value="in-transit">In Transit</option>
              <option value="out-for-delivery">Out for Delivery</option>
              <option value="delivered">Delivered</option>
              <option value="delayed">Delayed</option>
              <option value="failed">Failed</option>
              <option value="returned">Returned</option>
            </select>

            <ListSelect list="logistics_shipment_priority" keepEmpty
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Priority</option>
            </ListSelect>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
          <Filter className="w-4 h-4" />
          <span>Showing {filteredShipments.length} of {statusStats.total} shipments</span>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Shipment Details</th>
                <th>Customer</th>
                <th>Route</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Delivery Timeline</th>
                <th>Current Location</th>
              </tr>
            </thead>
            <tbody>
              {filteredShipments.map((shipment) => (
                <tr key={shipment.id}>
                  <td>
                    <div>
                      <p className="font-semibold text-gray-900">{shipment.shipmentNo}</p>
                      <p className="text-xs text-gray-500 font-mono mt-0.5">{shipment.trackingNumber}</p>
                      <p className="text-xs text-blue-600 mt-0.5">{shipment.orderNo}</p>
                    </div>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{shipment.customer}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Package className="w-3 h-3 text-gray-400" />
                      <span className="text-xs text-gray-500">{shipment.items} items, {shipment.weight}kg</span>
                    </div>
                  </td>
                  <td>
                    <div className="text-xs">
                      <p className="text-gray-600 mb-1">
                        <span className="font-medium">From:</span> {shipment.origin}
                      </p>
                      <p className="text-gray-600">
                        <span className="font-medium">To:</span> {shipment.destination}
                      </p>
                    </div>
                  </td>
                  <td>
                    <span className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(shipment.status)}`}>
                      {getStatusIcon(shipment.status)}
                      {(shipment.status ?? '').replace('-', ' ')}
                    </span>
                  </td>
                  <td>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(shipment.priority)}`}>
                      {shipment.priority}
                    </span>
                  </td>
                  <td>
                    <div className="text-xs">
                      <p className="text-gray-600 mb-1">
                        <span className="font-medium">Shipped:</span> {shipment.shipmentDate}
                      </p>
                      <p className="text-gray-600 mb-1">
                        <span className="font-medium">Expected:</span> {shipment.expectedDelivery}
                      </p>
                      {shipment.actualDelivery && (
                        <p className="text-green-600 font-medium">
                          <span>Delivered:</span> {shipment.actualDelivery}
                        </p>
                      )}
                    </div>
                  </td>
                  <td>
                    <p className="text-xs text-gray-900 font-medium mb-1">{shipment.currentLocation}</p>
                    <p className="text-xs text-gray-500">
                      <span className="font-medium">Carrier:</span> {shipment.carrier}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      Updated: {readable(shipment.lastUpdate)}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredShipments.length === 0 && (
          <div className="text-center py-6">
            <Package className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500 text-base mb-2">No shipments found</p>
            <p className="text-sm text-gray-400">Try adjusting your search or filter criteria</p>
          </div>
        )}
      </div>

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Status Definitions:</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-blue-700">
          <div className="flex items-start gap-2">
            <span className="font-medium">Pending:</span>
            <span>Shipment created, awaiting pickup from warehouse</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">Picked Up:</span>
            <span>Collected by carrier, in initial processing</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">In Transit:</span>
            <span>En route to destination through transit hubs</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">Out for Delivery:</span>
            <span>On delivery vehicle, arriving today</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">Delivered:</span>
            <span>Successfully delivered to customer</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">Delayed:</span>
            <span>Behind schedule due to unforeseen circumstances</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">Failed:</span>
            <span>Delivery attempt unsuccessful, retry scheduled</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-medium">Returned:</span>
            <span>Returned to origin due to rejection or failure</span>
          </div>
        </div>
      </div>
    </div>
  );
}
