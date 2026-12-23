'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Package, Plus, Search } from 'lucide-react';
import { LogisticsService } from '@/services/logistics.service';
import { dateText } from '@/lib/date-text';

/** A freight booking is a shipment: same record as Logistics > Shipping. */
interface Booking {
  id: string;
  shipmentNumber: string;
  trackingNumber: string;
  customerName: string;
  origin: string;
  destination: string;
  mode: string;
  status: string;
  carrier: string;
  weight: number;
  weightUnit: string;
  packages: number;
  pickupDate: string | null;
  deliveryDate: string | null;
  createdAt: string | null;
  freight: number;
  currency: string;
  contactPerson: string;
  contactPhone: string;
}

const STATUS_COLORS: Record<string, string> = {
  Draft: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  Confirmed: 'bg-green-100 text-green-700 border-green-200',
  Dispatched: 'bg-blue-100 text-blue-700 border-blue-200',
  'In Transit': 'bg-blue-100 text-blue-700 border-blue-200',
  'Out for Delivery': 'bg-blue-100 text-blue-700 border-blue-200',
  Delivered: 'bg-green-100 text-green-700 border-green-200',
  Failed: 'bg-red-100 text-red-700 border-red-200',
  Cancelled: 'bg-red-100 text-red-700 border-red-200',
};
const NEUTRAL = 'bg-gray-100 text-gray-700 border-gray-200';

const place = (...parts: unknown[]) => parts.filter(Boolean).join(', ') || '—';

const toBooking = (s: any): Booking => ({
  id: String(s.id),
  shipmentNumber: s.shipmentNumber ?? '',
  trackingNumber: s.trackingNumber ?? '',
  customerName: s.destinationName ?? '',
  origin: place(s.originCity ?? s.originName, s.originCountry),
  destination: place(s.destinationCity ?? s.destinationName, s.destinationCountry),
  mode: s.shipmentMode ?? '',
  status: s.status ?? '',
  carrier: s.transportCompanyName ?? '',
  weight: Number(s.totalWeight) || 0,
  weightUnit: s.weightUnit ?? 'kg',
  packages: Number(s.totalPackages) || 0,
  pickupDate: s.actualPickupDate ?? s.plannedPickupDate ?? null,
  deliveryDate: s.actualDeliveryDate ?? s.estimatedDeliveryDate ?? s.plannedDeliveryDate ?? null,
  createdAt: s.createdAt ?? null,
  freight: Number(s.freightCharges) || 0,
  currency: s.currency || 'INR',
  contactPerson: s.destinationContactPerson ?? '',
  contactPhone: s.destinationContactPhone ?? '',
});

const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort();

export default function FreightBookingPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoadError(null);
    try {
      const res: any = await LogisticsService.getShipments();
      const list: any[] = Array.isArray(res) ? res : (res?.data ?? res?.items ?? []);
      setBookings(list.map(toBooking));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const term = searchTerm.trim().toLowerCase();
  const filtered = bookings.filter(
    (b) =>
      (statusFilter === 'all' || b.status === statusFilter) &&
      (modeFilter === 'all' || b.mode === modeFilter) &&
      [b.shipmentNumber, b.trackingNumber, b.customerName].some((v) => v.toLowerCase().includes(term)),
  );

  const count = (...statuses: string[]) => bookings.filter((b) => statuses.includes(b.status)).length;
  const stats = [
    { label: 'Total Bookings', value: bookings.length },
    { label: 'Draft', value: count('Draft') },
    { label: 'Confirmed', value: count('Confirmed') },
    { label: 'In Transit', value: count('Dispatched', 'In Transit', 'Out for Delivery') },
    { label: 'Delivered', value: count('Delivered') },
    { label: 'Cancelled', value: count('Cancelled') },
  ];

  const filterClass = 'px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500';

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            aria-label="Back"
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Freight Booking</h1>
            <p className="text-sm text-gray-500 mt-1">Manage freight bookings and shipments</p>
          </div>
        </div>
        <button
          onClick={() => router.push('/logistics/shipping/add')}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          New Booking
        </button>
      </div>

      {loadError && (
        <div role="alert" className="mb-3 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-3">
        {stats.map((s) => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-xl p-3">
            <p className="text-2xl font-bold text-gray-900">{s.value}</p>
            <p className="text-xs font-medium text-gray-600">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by shipment, tracking number or customer..."
            className={`w-full pl-9 ${filterClass}`}
          />
        </div>
        <select
          aria-label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={filterClass}
        >
          <option value="all">All Status</option>
          {distinct(bookings.map((b) => b.status)).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Mode"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className={filterClass}
        >
          <option value="all">All Modes</option>
          {distinct(bookings.map((b) => b.mode)).map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <span className="text-sm text-gray-600">
          Showing {filtered.length} of {bookings.length} bookings
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {filtered.map((b) => (
          <div key={b.id} className="bg-white rounded-xl border border-gray-200 p-3 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h3 className="text-lg font-bold text-gray-900">{b.shipmentNumber}</h3>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-medium border ${STATUS_COLORS[b.status] ?? NEUTRAL}`}
                  >
                    {b.status}
                  </span>
                </div>
                <p className="text-sm font-semibold text-blue-600">{b.customerName}</p>
                {b.trackingNumber && <p className="text-xs text-gray-500 mt-0.5">Tracking: {b.trackingNumber}</p>}
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 mb-0.5">Freight charges</p>
                <p className="text-xl font-bold text-indigo-600">
                  {b.currency} {b.freight.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-2">
              <Detail label="Route" lines={[b.origin, `to ${b.destination}`]} />
              <Detail label="Cargo" lines={[`${b.packages.toLocaleString()} packages`, `${b.weight.toLocaleString()} ${b.weightUnit}`]} />
              <Detail label="Transport" lines={[b.mode, b.carrier]} />
              <Detail label="Schedule" lines={[`Pickup: ${dateText(b.pickupDate)}`, `Delivery: ${dateText(b.deliveryDate)}`]} />
              <Detail label="Contact" lines={[b.contactPerson, b.contactPhone]} />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-200">
              <p className="text-xs text-gray-500">Booked on {dateText(b.createdAt)}</p>
              <div className="flex gap-2">
                <button
                  onClick={() => router.push(`/logistics/shipping/view/${b.id}`)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm"
                >
                  View Details
                </button>
                <button
                  onClick={() => router.push(`/logistics/tracking/view/${b.id}`)}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium text-sm"
                >
                  Track Shipment
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {!loadError && filtered.length === 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <Package className="w-12 h-12 text-gray-400 mx-auto mb-2" />
          <p className="text-gray-500 text-lg">{loading ? 'Loading bookings...' : 'No bookings found'}</p>
        </div>
      )}
    </div>
  );
}

function Detail({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="bg-gray-50 rounded-lg p-3">
      <p className="text-xs text-gray-600 font-medium mb-1">{label}</p>
      {lines.filter(Boolean).map((line) => (
        <p key={line} className="text-sm text-gray-900">{line}</p>
      ))}
    </div>
  );
}
