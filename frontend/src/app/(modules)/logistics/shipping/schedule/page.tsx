'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogisticsService } from '@/services/logistics.service';
import {
  Truck,
  Package,
  MapPin,
  Search,
  Filter,
  Plus,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  AlertCircle,
  CheckCircle2,
  Clock3,
  ArrowUpRight,
  Building2,
  User,
} from 'lucide-react';
import { rowMatches } from '@/lib/row-search';

// Mock Schedule Data
interface ScheduleShipment {
    id: string;
    time: string;
    customer: string;
    destination: string;
    carrier: string;
    vehicle: string;
    items: number;
    weight: string;
    status: string;
    dock: string;
    recordId: string;
    date: string;
}

interface DockRow {
    dock: string;
    status: string;
    shipment: string | null;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function ShippingSchedulePage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [viewMode, setViewMode] = useState<'list' | 'timeline'>('list');
    const router = useRouter();
    const [allShipments, setAllShipments] = useState<ScheduleShipment[]>([]);
    const [dockStatus, setDockStatus] = useState<DockRow[]>([]);
    const scheduleData = allShipments.filter((s) => s.date === dayKey(selectedDate));
    const shiftDay = (days: number) => setSelectedDate((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
    const delayed = scheduleData.find((s) => s.status === 'Delayed');
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await LogisticsService.getShipments();
                const list = Array.isArray(res) ? res : ((res as any)?.data ?? (res as any)?.items ?? []);
                if (cancelled) return;
                const docks = await LogisticsService.getDockDoors().catch(() => []);
                if (cancelled) return;
                setDockStatus(
                    (docks as any[]).map((d) => ({
                        dock: d.doorName ?? d.doorNo ?? '',
                        status: d.status ?? 'Available',
                        shipment: d.currentVehicle ?? null,
                    })),
                );
                setAllShipments((list as any[]).map((r, i) => ({
                    recordId: String(r.id ?? ''),
                    date: (() => {
                        const v = r.plannedPickupDate ?? r.scheduledDate ?? r.shipDate ?? r.createdAt;
                        return v ? dayKey(new Date(v)) : '';
                    })(),
                    id: String(r.shipmentNumber ?? r.id ?? i),
                    time: r.plannedPickupDate ? new Date(r.plannedPickupDate).toTimeString().slice(0, 5) : (r.scheduledTime ?? r.time ?? ''),
                    customer: r.customerName ?? r.destinationName ?? r.customer ?? '',
                    destination: r.destinationCity ?? r.destinationAddress ?? r.destination ?? '',
                    carrier: r.carrier ?? r.carrierName ?? r.transportCompany ?? '',
                    vehicle: r.vehicleNumber ?? r.vehicle ?? '',
                    items: Number(r.itemCount ?? r.items ?? 0),
                    weight: r.weight != null ? String(r.weight) : '',
                    status: r.status ?? 'Scheduled',
                    dock: r.dock ?? r.dockDoor ?? '',
                })));
            } catch (e) {
                if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load schedule');
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'On Time': return 'bg-green-50 text-green-600 border-green-200';
            case 'Loading': return 'bg-blue-50 text-blue-600 border-blue-200';
            case 'Delayed': return 'bg-red-50 text-red-600 border-red-200';
            case 'Scheduled': return 'bg-gray-50 text-gray-600 border-gray-200';
            default: return 'bg-gray-50 text-gray-600 border-gray-200';
        }
    };

    const getDockStatusColor = (status: string) => {
        switch (status) {
            case 'Occupied': return 'bg-blue-500';
            case 'Available': return 'bg-green-500';
            case 'Reserved': return 'bg-yellow-500';
            default: return 'bg-gray-500';
        }
    };

    const formatDate = (date: Date) => {
        return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    };

    return (
        <div className="p-3 space-y-2 text-sm font-medium">
            {loadError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
                    {loadError}
                </div>
            )}
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                        Shipping Schedule
                    </h1>
                    <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
                        Daily outbound shipment scheduling and dock management
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                        <button
                            onClick={() => setViewMode('list')}
                            className={`px-3 py-2 text-xs font-semibold uppercase ${viewMode === 'list' ? 'bg-orange-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                        >
                            List View
                        </button>
                        <button
                            onClick={() => setViewMode('timeline')}
                            className={`px-3 py-2 text-xs font-semibold uppercase ${viewMode === 'timeline' ? 'bg-orange-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                        >
                            Timeline
                        </button>
                    </div>
                    <Button onClick={() => router.push('/logistics/shipping/add')}>
                        <Plus /> Schedule Shipment
                    </Button>
                </div>
            </div>

            {/* Date Navigation */}
            <div className="bg-white rounded-lg border border-gray-100 p-3">
                <div className="flex items-center justify-between">
                    <Button variant="ghost" size="icon" title="Previous day" onClick={() => shiftDay(-1)}>
                        <ChevronLeft />
                    </Button>
                    <div className="text-center">
                        <p className="text-base font-semibold text-gray-900">{formatDate(selectedDate)}</p>
                        <p className="text-xs text-gray-500 mt-1 capitalize">
                            {scheduleData.length} shipments scheduled
                        </p>
                    </div>
                    <Button variant="ghost" size="icon" title="Next day" onClick={() => shiftDay(1)}>
                        <ChevronRight />
                    </Button>
                </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <Truck className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-gray-400">Total Shipments</p>
                        <p className="text-xl font-semibold text-gray-900 italic">{scheduleData.length}</p>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-gray-400">On Time</p>
                        <p className="text-xl font-semibold text-green-600 italic">
                            {scheduleData.filter(s => s.status === 'On Time').length}
                        </p>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <AlertCircle className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-gray-400">Delayed</p>
                        <p className="text-xl font-semibold text-red-600 italic">
                            {scheduleData.filter(s => s.status === 'Delayed').length}
                        </p>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <Package className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-gray-400">Total Items</p>
                        <p className="text-xl font-semibold text-gray-900 italic">
                            {scheduleData.reduce((sum, s) => sum + (Number(s.items) || 0), 0)}
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
                {/* Schedule List */}
                <div className="lg:col-span-3 bg-white rounded-lg border border-gray-100 overflow-hidden">
                    <div className="p-3 border-b border-gray-50 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 capitalize">
                             Today's Schedule
                        </h3>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search shipments..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="h-8 pl-8 bg-gray-50 w-64 rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                    </div>

                    <div className="divide-y divide-gray-50">
                        {scheduleData.filter((r) => rowMatches(r, searchTerm)).map((shipment) => (
                            <div key={shipment.id} className="p-3 hover:bg-gray-50 transition-colors cursor-pointer group">
                                <div className="flex items-start gap-2">
                                    <div className="text-center min-w-[60px]">
                                        <p className="text-xl font-semibold text-gray-900 italic">{shipment.time}</p>
                                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase border ${getStatusColor(shipment.status)}`}>
                                            {shipment.status}
                                        </span>
                                    </div>

                                    <div className="flex-1">
                                        <div className="flex items-start justify-between">
                                            <div>
                                                <h4 className="font-semibold text-gray-900 group-hover:text-orange-600 transition-colors flex items-center gap-2">
                                                    {shipment.id}
                                                    <span className="text-xs text-gray-400 font-normal">{shipment.dock}</span>
                                                </h4>
                                                <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                                                    <Building2 className="w-3 h-3" /> {shipment.customer}
                                                </p>
                                            </div>
                                            <Button variant="ghost" size="icon" title="Open shipment" onClick={() => router.push(`/logistics/shipping/view/${shipment.recordId}`)} className="opacity-0">
                                                <MoreVertical />
                                            </Button>
                                        </div>

                                        <div className="flex items-center gap-3 mt-3 text-xs text-gray-500">
                                            <span className="flex items-center gap-1">
                                                <MapPin className="w-3 h-3" /> {shipment.destination}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Truck className="w-3 h-3" /> {shipment.carrier}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Package className="w-3 h-3" /> {shipment.items} items ({shipment.weight})
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Dock Status Sidebar */}
                <div className="space-y-2">
                    <div className="bg-white rounded-lg border border-gray-100 p-3">
                        <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 mb-2 capitalize">
                             Dock Status
                        </h3>
                        <div className="space-y-2">
                            {dockStatus.map((dock) => (
                                <div key={dock.dock} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 transition-colors">
                                    <div className="flex items-center gap-2">
                                        <span className={`w-2 h-2 rounded-full ${getDockStatusColor(dock.status)}`}></span>
                                        <span className="text-xs font-semibold text-gray-700">{dock.dock}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className={`text-xs font-semibold uppercase ${dock.status === 'Available' ? 'text-green-600' :
                                                dock.status === 'Occupied' ? 'text-blue-600' : 'text-yellow-600'
                                            }`}>
                                            {dock.status}
                                        </span>
                                        {dock.shipment && (
                                            <p className="text-xs text-gray-400">{dock.shipment}</p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {delayed && (
                    <div className="bg-orange-50 p-3 rounded-lg border border-orange-100">
                        <h3 className="text-sm font-semibold text-orange-800 italic flex items-center gap-2 mb-2 capitalize">
                            <AlertCircle className="w-4 h-4" /> Attention Required
                        </h3>
                        <p className="text-xs text-orange-700 font-semibold">
                            Shipment {delayed.id} for {delayed.customer} is delayed.
                        </p>
                        <button onClick={() => router.push(`/logistics/shipping/view/${delayed.recordId}`)} className="mt-3 text-xs font-semibold text-orange-800 flex items-center gap-1 hover:text-orange-900 capitalize">
                            View Details <ArrowUpRight className="w-3 h-3" />
                        </button>
                    </div>
                    )}
                </div>
            </div>
        </div>
    );
}
