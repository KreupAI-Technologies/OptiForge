'use client';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { use } from 'react';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import apiClient from '@/lib/api-client';
import { shipmentService } from '@/services/shipment.service';
import { toShipmentView, type ApiShipmentDetail, type ShipmentView } from '@/components/logistics/shipment-view';
import {
  ArrowLeft,
  Edit,
  Package,
  Truck,
  Calendar,
  User,
  Phone,
  Mail,
  FileText,
  Download,
  CheckCircle,
  XCircle,
  AlertTriangle,
  TrendingUp,
  DollarSign,
} from 'lucide-react';

import { exportReport } from '@/lib/report-export';
interface TrackingEvent {
  id: string;
  timestamp: string;
  location: string;
  status: string;
  description: string;
  updatedBy: string;
}

/** Tracking event types as the shipment status they represent (for the icon). */
const EVENT_STATUS: Record<string, string> = {
  Delivered: 'delivered',
  Dispatched: 'in_transit',
  'In Transit': 'in_transit',
  'Out for Delivery': 'in_transit',
  'Picked Up': 'in_transit',
};

export default function ShippingViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'details' | 'items' | 'tracking'>('details');

  const [shipment, setShipment] = useState<ShipmentView | null>(null);
  const [trackingEvents, setTrackingEvents] = useState<TrackingEvent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [record, tracking] = await Promise.all([
          apiClient.get<ApiShipmentDetail>(`/logistics/shipments/${params.id}`).then((r) => r.data),
          shipmentService.getTracking(params.id),
        ]);
        if (cancelled) return;
        setShipment(toShipmentView(record));
        setTrackingEvents(
          [...tracking.events].reverse().map((e, i) => ({
            id: `${e.eventTimestamp}-${i}`,
            timestamp: dateTimeText(e.eventTimestamp),
            location: e.locationName ?? '',
            status: EVENT_STATUS[e.eventType] ?? e.eventType,
            description: e.description || e.eventType,
            updatedBy: e.recordedBy || e.dataSource || '—',
          })),
        );
      } catch (e: any) {
        if (!cancelled) {
          setLoadError(e?.response?.status === 404 ? 'Shipment not found' : 'Failed to load the shipment');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'delivered':
        return { label: 'Delivered', color: 'bg-green-100 text-green-700', icon: <CheckCircle className="w-4 h-4" /> };
      case 'in_transit':
        return { label: 'In Transit', color: 'bg-blue-100 text-blue-700', icon: <Truck className="w-4 h-4" /> };
      case 'scheduled':
        return { label: 'Scheduled', color: 'bg-purple-100 text-purple-700', icon: <Calendar className="w-4 h-4" /> };
      case 'delayed':
        return { label: 'Delayed', color: 'bg-yellow-100 text-yellow-700', icon: <AlertTriangle className="w-4 h-4" /> };
      case 'cancelled':
        return { label: 'Cancelled', color: 'bg-red-100 text-red-700', icon: <XCircle className="w-4 h-4" /> };
      case 'failed':
        return { label: 'Failed', color: 'bg-red-100 text-red-700', icon: <XCircle className="w-4 h-4" /> };
      case 'returned':
        return { label: 'Returned', color: 'bg-yellow-100 text-yellow-700', icon: <AlertTriangle className="w-4 h-4" /> };
      case 'draft':
        return { label: 'Draft', color: 'bg-gray-100 text-gray-700', icon: <FileText className="w-4 h-4" /> };
      default:
        return { label: status, color: 'bg-gray-100 text-gray-700', icon: <Package className="w-4 h-4" /> };
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'bg-red-100 text-red-700';
      case 'express': return 'bg-orange-100 text-orange-700';
      case 'standard': return 'bg-blue-100 text-blue-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  if (!shipment) {
    return (
      <div className="p-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="mb-3">
          <ArrowLeft />
        </Button>
        <p className={loadError ? 'text-red-600' : 'text-gray-500'}>{loadError ?? 'Loading shipment…'}</p>
      </div>
    );
  }

  const statusConfig = getStatusConfig(shipment.status);

  return (
    <div className="p-3 space-y-2">
      {loadError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
          {loadError}
        </div>
      )}
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-xl font-semibold text-gray-900">Shipment Details</h1>
              <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold ${statusConfig.color}`}>
                {statusConfig.icon}
                {statusConfig.label}
              </span>
              <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${getPriorityColor(shipment.priority)}`}>
                {(shipment.priority ?? '').toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <FileText className="w-4 h-4" />
                <span className="font-mono font-semibold">{shipment.shipmentNumber}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                {shipment.shipmentDate}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Truck className="w-4 h-4" />
                {shipment.carrier}
              </span>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => exportReport(`Shipment ${shipment.id}`, { ...shipment, items: shipment.items, trackingEvents })}>
            <Download />
            Export
          </Button>
          <Button
            onClick={() => router.push(`/logistics/shipping/edit/${params.id}`)}
          >
            <Edit />
            Edit Shipment
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-5 gap-2">
        <div className="bg-primary-600 p-3 rounded-lg text-white">
          <div className="flex items-center justify-between mb-2">
            <Package className="w-5 h-5 opacity-80" />
          </div>
          <div className="text-xl font-semibold mb-1">{shipment.numberOfPackages}</div>
          <div className="text-blue-100 text-sm">Packages</div>
        </div>

        <div className="bg-green-600 p-3 rounded-lg text-white">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="w-5 h-5 opacity-80" />
          </div>
          <div className="text-xl font-semibold mb-1">{shipment.totalWeight}</div>
          <div className="text-green-100 text-sm">Total Weight ({shipment.weightUnit})</div>
        </div>

        <div className="bg-primary-600 p-3 rounded-lg text-white">
          <div className="flex items-center justify-between mb-2">
            <Package className="w-5 h-5 opacity-80" />
          </div>
          <div className="text-xl font-semibold mb-1">{shipment.totalVolume}</div>
          <div className="text-purple-100 text-sm">Volume ({shipment.volumeUnit})</div>
        </div>

        <div className="bg-orange-600 p-3 rounded-lg text-white">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-5 h-5 opacity-80" />
          </div>
          <div className="text-xl font-semibold mb-1">₹{((Number(shipment.totalCharges) || 0) / 1000).toFixed(1)}K</div>
          <div className="text-orange-100 text-sm">Total Charges</div>
        </div>

        <div className="bg-primary-600 p-3 rounded-lg text-white">
          <div className="flex items-center justify-between mb-2">
            <Truck className="w-5 h-5 opacity-80" />
          </div>
          <div className="text-xl font-semibold mb-1">{(shipment.items ?? []).length}</div>
          <div className="text-indigo-100 text-sm">Line Items</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <div className="flex gap-3">
          <button
            onClick={() => setActiveTab('details')}
            className={`pb-3 px-1 border-b-2 font-medium transition-colors ${
              activeTab === 'details'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Shipment Details
          </button>
          <button
            onClick={() => setActiveTab('items')}
            className={`pb-3 px-1 border-b-2 font-medium transition-colors ${
              activeTab === 'items'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Items ({(shipment.items ?? []).length})
          </button>
          <button
            onClick={() => setActiveTab('tracking')}
            className={`pb-3 px-1 border-b-2 font-medium transition-colors ${
              activeTab === 'tracking'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Tracking History
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'details' && (
        <div className="space-y-2">
          {/* Shipment Information */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                Shipment Information
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Shipment Number</span>
                  <span className="font-mono font-semibold text-gray-900">{shipment.shipmentNumber}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Order Reference</span>
                  <span className="font-mono font-semibold text-blue-600">{shipment.orderNumber || "—"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Shipment Date</span>
                  <span className="font-medium text-gray-900">{shipment.shipmentDate}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Expected Delivery</span>
                  <span className="font-medium text-gray-900">{shipment.deliveryDate || 'TBD'}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Shipment Type</span>
                  <span className="font-medium text-gray-900 capitalize">{shipment.shipmentType}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-gray-600">Status</span>
                  <span className={`px-2 py-1 rounded text-sm font-semibold ${statusConfig.color}`}>
                    {statusConfig.label}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                Carrier & Vehicle
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Carrier</span>
                  <span className="font-semibold text-gray-900">{shipment.carrier}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Service</span>
                  <span className="font-medium text-gray-900">{shipment.carrierService || "—"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Tracking Number</span>
                  <span className="font-mono font-semibold text-blue-600">{shipment.trackingNumber || "—"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Vehicle Number</span>
                  <span className="font-mono font-semibold text-gray-900">{shipment.vehicleNumber || "—"}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="text-gray-600">Driver Name</span>
                  <span className="font-medium text-gray-900">{shipment.driverName || "—"}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-gray-600">Driver Phone</span>
                  <span className="font-medium text-gray-900">{shipment.driverPhone || "—"}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Locations */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                From Location
              </h3>
              <div className="space-y-2">
                <div>
                  <label className="text-sm text-gray-600 block mb-1">Location Name</label>
                  <p className="font-semibold text-gray-900">{shipment.fromLocation.name}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-600 block mb-1">Address</label>
                  <p className="text-sm text-gray-700">{shipment.fromLocation.address}</p>
                  <p className="text-sm text-gray-700">
                    {shipment.fromLocation.city}, {shipment.fromLocation.state} - {shipment.fromLocation.pincode}
                  </p>
                </div>
                <div>
                  <label className="text-sm text-gray-600 block mb-1">Contact</label>
                  <p className="font-medium text-gray-900">{shipment.fromLocation.contactPerson || "—"}</p>
                  <p className="text-sm text-gray-700">{shipment.fromLocation.contactPhone}</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                To Location
              </h3>
              <div className="space-y-2">
                <div>
                  <label className="text-sm text-gray-600 block mb-1">Location Name</label>
                  <p className="font-semibold text-gray-900">{shipment.toLocation.name}</p>
                </div>
                <div>
                  <label className="text-sm text-gray-600 block mb-1">Address</label>
                  <p className="text-sm text-gray-700">{shipment.toLocation.address}</p>
                  <p className="text-sm text-gray-700">
                    {shipment.toLocation.city}, {shipment.toLocation.state} - {shipment.toLocation.pincode}
                  </p>
                </div>
                <div>
                  <label className="text-sm text-gray-600 block mb-1">Contact</label>
                  <p className="font-medium text-gray-900">{shipment.toLocation.contactPerson || "—"}</p>
                  <p className="text-sm text-gray-700">{shipment.toLocation.contactPhone}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Charges */}
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Charges Breakdown
            </h3>
            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-gray-600">Freight Charges</span>
                <span className="font-semibold text-gray-900">₹{(shipment.freightCharges ?? 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-gray-600">Insurance Charges</span>
                <span className="font-semibold text-gray-900">₹{(shipment.insuranceCharges ?? 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-gray-600">Other Charges</span>
                <span className="font-semibold text-gray-900">₹{(shipment.otherCharges ?? 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-2 border-t-2 border-gray-200">
                <span className="text-base font-semibold text-gray-900">Total Charges</span>
                <span className="text-base font-semibold text-green-700">₹{(shipment.totalCharges ?? 0).toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Special Instructions */}
          {shipment.specialInstructions && (
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Special Instructions</h3>
              <p className="text-gray-700 leading-relaxed">{shipment.specialInstructions}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'items' && (
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Shipment Items</h3>
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Item Code</th>
                  <th>Item Name</th>
                  <th className="text-center">Quantity</th>
                  <th className="text-center">Weight (KG)</th>
                  <th className="text-center">Volume (CBM)</th>
                  <th>Package #</th>
                </tr>
              </thead>
              <tbody>
                {(shipment.items ?? []).map((item, index) => (
                  <tr key={index}>
                    <td>
                      <span className="font-mono font-medium text-blue-600">{item.itemCode}</span>
                    </td>
                    <td>
                      <span className="font-medium text-gray-900">{item.itemName}</span>
                    </td>
                    <td className="text-center">
                      <span className="font-semibold text-gray-900">{item.quantity} {item.uom}</span>
                    </td>
                    <td className="text-center">
                      <span className="text-gray-700">{item.weight}</span>
                    </td>
                    <td className="text-center">
                      <span className="text-gray-700">{item.volume}</span>
                    </td>
                    <td>
                      <span className="font-mono text-gray-700">{item.packageNumber}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-gray-50">
                  <td colSpan={3} className="text-right font-semibold text-gray-900">Totals:</td>
                  <td className="text-center font-semibold text-gray-900">{shipment.totalWeight}</td>
                  <td className="text-center font-semibold text-gray-900">{shipment.totalVolume}</td>
                  <td></td>
                </tr>
              </tfoot>
            </DataGrid>
          </div>
        </div>
      )}

      {activeTab === 'tracking' && (
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Tracking History
          </h3>
          <div className="space-y-2">
            {trackingEvents.length === 0 && (
              <p className="text-sm text-gray-500">No tracking events recorded yet.</p>
            )}
            {trackingEvents.map((event, index) => (
              <div key={event.id} className="flex gap-2">
                <div className="flex flex-col items-center">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    event.status === 'delivered' ? 'bg-green-100 text-green-600' :
                    event.status === 'in_transit' ? 'bg-blue-100 text-blue-600' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {event.status === 'delivered' ? <CheckCircle className="w-4 h-4" /> :
                     event.status === 'in_transit' ? <Truck className="w-4 h-4" /> :
                     <Package className="w-4 h-4" />}
                  </div>
                  {index < trackingEvents.length - 1 && (
                    <div className="w-0.5 h-full bg-gray-200 my-1" />
                  )}
                </div>
                <div className="flex-1 pb-3">
                  <div className="flex items-start justify-between mb-1">
                    <h4 className="font-semibold text-gray-900">{event.description}</h4>
                    <span className="text-xs text-gray-500">{event.timestamp}</span>
                  </div>
                  <p className="text-sm text-gray-600 mb-1">{event.location}</p>
                  <p className="text-xs text-gray-500">Updated by {event.updatedBy}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
