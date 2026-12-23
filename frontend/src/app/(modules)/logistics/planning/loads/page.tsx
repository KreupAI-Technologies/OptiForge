'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, timeText } from '@/lib/date-text';
import React, { useState, useEffect, useRef } from 'react';
import { LogisticsService } from '@/services/logistics.service';
import {
  Package,
  Plus,
  Edit2,
  Eye,
  Search,
  Weight,
  Box,
  TrendingUp,
  Truck,
  AlertTriangle,
  CheckCircle,
  Calendar
} from 'lucide-react';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { LOAD_PLAN_FIELDS } from '@/components/logistics/record-fields';
interface LoadDetails {
  id: number;
  loadId: string;
  loadName: string;
  vehicleType: string;
  origin: string;
  destination: string;
  shipments: number;
  totalWeight: number; // in kg
  totalVolume: number; // in cubic meters
  vehicleCapacityWeight: number;
  vehicleCapacityVolume: number;
  loadingDate: string;
  estimatedDeparture: string;
  routeCode: string;
  priority: 'urgent' | 'high' | 'normal' | 'low';
  loadUtilization: number; // percentage
  status: 'planning' | 'ready' | 'loading' | 'loaded' | 'dispatched';
  assignedTo: string;
  specialRequirements: string[];
  totalValue: number;
}

export default function LoadPlanningPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');

  const [loads, setLoads] = useState<LoadDetails[]>([]);

  useEffect(() => {
    const loadLoadPlans = async () => {
      try {
        const rows = await LogisticsService.getLoadPlans();
        const mapped: LoadDetails[] = (rows || []).map((row: any, index: number) => ({
          id: typeof row.id === 'number' ? row.id : index + 1,
          loadId: row.loadId ?? row.loadNumber ?? String(row.id ?? ''),
          loadName: row.loadName ?? row.loadType ?? '',
          vehicleType: row.vehicleType ?? row.loadType ?? '',
          origin: row.origin ?? '',
          destination: row.destination ?? '',
          shipments: row.shipments ?? 0,
          totalWeight: row.totalWeight ?? 0,
          totalVolume: row.totalVolume ?? 0,
          vehicleCapacityWeight: row.vehicleCapacityWeight ?? 0,
          vehicleCapacityVolume: row.vehicleCapacityVolume ?? 0,
          loadingDate: row.loadingDate ?? row.planDate ?? '',
          estimatedDeparture: row.estimatedDeparture ?? row.planDate ?? '',
          routeCode: row.routeCode ?? '',
          priority: row.priority ?? 'normal',
          loadUtilization: row.loadUtilization ?? 0,
          status: row.status ?? 'planning',
          assignedTo: row.assignedTo ?? '',
          specialRequirements: Array.isArray(row.specialRequirements) ? row.specialRequirements : [],
          totalValue: row.totalValue ?? 0,
        }));
        mapped.forEach((m: object, i: number) => rawOf.current.set(m, (rows || [])[i] as unknown as Record<string, unknown>));
        setLoads(mapped);
      } catch (error) {
        setLoads([]);
      }
    };
    loadLoadPlans();
  }, [reloadKey]);

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'planning': 'text-blue-600 bg-blue-50 border-blue-200',
      'ready': 'text-green-600 bg-green-50 border-green-200',
      'loading': 'text-yellow-600 bg-yellow-50 border-yellow-200',
      'loaded': 'text-purple-600 bg-purple-50 border-purple-200',
      'dispatched': 'text-gray-600 bg-gray-50 border-gray-200'
    };
    return colors[status] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getPriorityColor = (priority: string) => {
    const colors: { [key: string]: string } = {
      'urgent': 'text-red-600 bg-red-50 border-red-200',
      'high': 'text-orange-600 bg-orange-50 border-orange-200',
      'normal': 'text-blue-600 bg-blue-50 border-blue-200',
      'low': 'text-gray-600 bg-gray-50 border-gray-200'
    };
    return colors[priority] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getUtilizationColor = (utilization: number) => {
    if (utilization >= 90) return 'text-green-600';
    if (utilization >= 75) return 'text-yellow-600';
    return 'text-red-600';
  };

  const totalLoads = loads.length;
  const readyLoads = loads.filter(l => l.status === 'ready' || l.status === 'loaded').length;
  const avgUtilization = (loads.reduce((sum, l) => sum + (Number(l.loadUtilization) || 0), 0) / (totalLoads || 1)).toFixed(1);
  const totalShipments = loads.reduce((sum, l) => sum + (Number(l.shipments) || 0), 0);

  const filteredLoads = loads.filter(load => {
    const matchesSearch = (load.loadId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (load.loadName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (load.origin ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (load.destination ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || load.status === selectedStatus;
    const matchesPriority = selectedPriority === 'all' || load.priority === selectedPriority;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Load Planning</span>
          </h1>
          <p className="text-gray-600 mt-1">Optimize vehicle loading and cargo consolidation</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button onClick={() => setDialog({ mode: 'create' })}>
            <Plus />
            <span>Create Load</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalLoads}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Loads</div>
          <div className="text-xs text-gray-600 mt-1">Active Planning</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{readyLoads}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Ready for Dispatch</div>
          <div className="text-xs text-gray-600 mt-1">Loaded & Ready</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgUtilization}%</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Utilization</div>
          <div className="text-xs text-gray-600 mt-1">Capacity Usage</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Box className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalShipments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Shipments</div>
          <div className="text-xs text-gray-600 mt-1">In All Loads</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search loads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="planning">Planning</option>
            <option value="ready">Ready</option>
            <option value="loading">Loading</option>
            <option value="loaded">Loaded</option>
            <option value="dispatched">Dispatched</option>
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* Loads Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Load Details</th>
                <th>Vehicle Type</th>
                <th>Route</th>
                <th>Shipments</th>
                <th>Weight/Volume</th>
                <th>Utilization</th>
                <th>Priority</th>
                <th>Departure</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLoads.map((load) => (
                <tr key={load.id}>
                  <td>
                    <div className="font-medium text-gray-900">{load.loadId}</div>
                    <div className="text-gray-600">{load.loadName}</div>
                    <div className="text-xs text-gray-500 mt-1">Assigned: {load.assignedTo}</div>
                    {(load.specialRequirements ?? []).length > 0 && (
                      <div className="flex items-center space-x-1 mt-1">
                        <AlertTriangle className="w-3 h-3 text-orange-500" />
                        <span className="text-xs text-orange-600">{(load.specialRequirements ?? []).join(', ')}</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center space-x-2 font-medium text-gray-900">
                      <Truck className="w-4 h-4 text-gray-400" />
                      <span>{load.vehicleType}</span>
                    </div>
                  </td>
                  <td>
                    <div className="text-gray-900">{load.origin}</div>
                    <div className="text-gray-600">→ {load.destination}</div>
                    <div className="text-xs text-gray-500 mt-1">{load.routeCode}</div>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center space-x-1">
                      <Box className="w-4 h-4 text-gray-400" />
                      <span className="font-semibold text-gray-900">{load.shipments}</span>
                    </div>
                  </td>
                  <td>
                    <div className="text-gray-900">
                      <div className="flex items-center space-x-1">
                        <Weight className="w-3 h-3 text-gray-400" />
                        <span>{((Number(load.totalWeight) || 0) / 1000).toFixed(1)}T / {((Number(load.vehicleCapacityWeight) || 0) / 1000).toFixed(1)}T</span>
                      </div>
                      <div className="flex items-center space-x-1 mt-1">
                        <Box className="w-3 h-3 text-gray-400" />
                        <span>{load.totalVolume}m³ / {load.vehicleCapacityVolume}m³</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2 w-20">
                        <div
                          className={`h-2 rounded-full ${
                            load.loadUtilization >= 90 ? 'bg-green-500' :
                            load.loadUtilization >= 75 ? 'bg-yellow-500' :
                            'bg-red-500'
                          }`}
                          style={{ width: `${load.loadUtilization}%` }}
                        />
                      </div>
                      <span className={`font-semibold ${getUtilizationColor(load.loadUtilization)}`}>
                        {load.loadUtilization}%
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(load.priority)}`}>
                      {(load.priority ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <div>
                        <div>{dateText(load.estimatedDeparture)}</div>
                        <div className="text-xs text-gray-500">{timeText(load.estimatedDeparture, [], { hour: '2-digit', minute: '2-digit' })}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(load.status)}`}>
                      {(load.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'view', record: rawOf.current.get(load) })}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'edit', record: rawOf.current.get(load) })}>
                        <Edit2 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Load Optimization Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Load Optimization</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Maximize vehicle capacity utilization by consolidating shipments efficiently.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Target: 90%+ utilization for efficiency</div>
            <div>• Weight and volume constraints</div>
            <div>• Consider route compatibility</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Truck className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Vehicle Selection</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Choose appropriate vehicle type based on cargo requirements and route conditions.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Match capacity to load requirements</div>
            <div>• Special requirements (temp control, etc.)</div>
            <div>• Cost optimization</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Special Requirements</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Handle cargo with specific handling, storage, or transport requirements.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Temperature controlled goods</div>
            <div>• Fragile or hazardous materials</div>
            <div>• Oversized items or special handling</div>
          </div>
        </div>
      </div>
      <RecordDialogHost
        state={dialog}
        setState={setDialog}
        onSaved={() => setReloadKey((k) => k + 1)}
        resource="management/load-plans"
        noun="Load plan"
        fields={LOAD_PLAN_FIELDS}
      />
    </div>
  );
}
