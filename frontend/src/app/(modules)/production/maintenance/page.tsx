'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Wrench, Clock, AlertTriangle, CheckCircle, TrendingUp, Calendar, Package } from 'lucide-react';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { productionMesService } from '@/services/production/production-mes.service';
import { compactMoney } from '@/lib/currency';

interface EquipmentStatus {
  id: string;
  equipmentCode: string;
  equipmentName: string;
  location: string;
  status: 'operational' | 'maintenance' | 'breakdown' | 'idle';
  utilization: number;
  lastMaintenance: string;
  nextMaintenance: string;
  daysUntilMaintenance: number;
  mtbf: number; // Mean Time Between Failures (hours)
  mttr: number; // Mean Time To Repair (hours)
  breakdownCount: number;
  maintenanceCost: number;
  criticalityLevel: 'critical' | 'high' | 'medium' | 'low'; currency?: string;
}

interface MaintenanceAlert {
  id: string;
  alertType: 'overdue' | 'due-soon' | 'breakdown' | 'spare-shortage';
  severity: 'critical' | 'high' | 'medium' | 'low';
  equipmentCode: string;
  equipmentName: string;
  message: string;
  dueDate: string;
  assignedTo: string | null;
}

export default function MaintenanceDashboardPage() {
  const router = useRouter();
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Equipment status (live)
  const [equipmentStatus, setEquipmentStatus] = useState<EquipmentStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const raw = (await ProductionOrphanService.getMaintenanceRequests()) as any[];
        const mapped: EquipmentStatus[] = (raw || []).map((r: any) => ({
          id: String(r.id ?? ''),
          equipmentCode: String(r.equipmentCode ?? ''),
          equipmentName: String(r.equipmentName ?? ''),
          location: String(r.location ?? ''),
          status: (r.status ?? 'idle') as EquipmentStatus['status'],
          utilization: Number(r.utilization ?? 0),
          lastMaintenance: String(r.lastMaintenance ?? ''),
          nextMaintenance: String(r.nextMaintenance ?? ''),
          daysUntilMaintenance: Number(r.daysUntilMaintenance ?? 0),
          mtbf: Number(r.mtbf ?? 0),
          mttr: Number(r.mttr ?? 0),
          breakdownCount: Number(r.breakdownCount ?? 0),
          maintenanceCost: Number(r.maintenanceCost ?? 0),
          criticalityLevel: (r.criticalityLevel ?? 'low') as EquipmentStatus['criticalityLevel'], currency: r.currency,
        }));
        if (!cancelled) setEquipmentStatus(mapped);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setEquipmentStatus([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  // Alerts from open breakdown requests and overdue / due-soon preventive tasks
  const [maintenanceAlerts, setMaintenanceAlerts] = useState<MaintenanceAlert[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [requests, pm] = await Promise.all([
        productionMesService.listMaintenanceRequests().catch(() => []),
        productionMesService.listPreventiveTasks().catch(() => []),
      ]);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const alerts: MaintenanceAlert[] = [];
      requests
        .filter((r) => r.requestType === 'breakdown' && !['completed', 'rejected'].includes(r.status))
        .forEach((r) => alerts.push({
          id: `req-${r.id}`,
          alertType: 'breakdown',
          severity: r.priority === 'critical' || r.priority === 'high' ? 'critical' : 'high',
          equipmentCode: r.equipmentCode || '',
          equipmentName: r.equipmentName || r.equipmentCode || '—',
          message: r.description || 'Breakdown reported',
          dueDate: r.requestDate ? r.requestDate.slice(0, 10) : '',
          assignedTo: r.assignedTo,
        }));
      pm.filter((t) => t.nextDue && t.status !== 'completed').forEach((t) => {
        const days = Math.round((new Date(t.nextDue as string).getTime() - today.getTime()) / 86400000);
        if (days > 14) return;
        alerts.push({
          id: `pm-${t.id}`,
          alertType: days < 0 ? 'overdue' : 'due-soon',
          severity: days < 0 ? 'high' : 'medium',
          equipmentCode: t.equipmentCode || '',
          equipmentName: t.equipmentName || t.equipmentCode || '—',
          message: days < 0 ? `${t.taskType} overdue by ${-days} days` : `${t.taskType} due in ${days} days`,
          dueDate: String(t.nextDue).slice(0, 10),
          assignedTo: t.assignedTo,
        });
      });
      if (!cancelled) setMaintenanceAlerts(alerts);
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredEquipment = equipmentStatus.filter(eq => {
    return filterStatus === 'all' || eq.status === filterStatus;
  });

  const totalEquipment = equipmentStatus.length;
  const operational = equipmentStatus.filter(e => e.status === 'operational').length;
  const underMaintenance = equipmentStatus.filter(e => e.status === 'maintenance').length;
  const breakdown = equipmentStatus.filter(e => e.status === 'breakdown').length;
  const avgUtilization = totalEquipment ? equipmentStatus.reduce((sum, e) => sum + (Number(e.utilization) || 0), 0) / totalEquipment : 0;
  const overdueMaintenance = equipmentStatus.filter(e => e.daysUntilMaintenance < 0).length;
  const totalMaintenanceCost = equipmentStatus.reduce((sum, e) => sum + (Number(e.maintenanceCost) || 0), 0);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'operational': return 'text-green-700 bg-green-100 border-green-200';
      case 'maintenance': return 'text-blue-700 bg-blue-100 border-blue-200';
      case 'breakdown': return 'text-red-700 bg-red-100 border-red-200';
      case 'idle': return 'text-gray-700 bg-gray-100 border-gray-200';
      default: return 'text-gray-700 bg-gray-100 border-gray-200';
    }
  };

  const getCriticalityColor = (level: string) => {
    switch (level) {
      case 'critical': return 'text-red-700 bg-red-100';
      case 'high': return 'text-orange-700 bg-orange-100';
      case 'medium': return 'text-yellow-700 bg-yellow-100';
      case 'low': return 'text-green-700 bg-green-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getAlertSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-50 border-red-200';
      case 'high': return 'bg-orange-50 border-orange-200';
      case 'medium': return 'bg-yellow-50 border-yellow-200';
      case 'low': return 'bg-blue-50 border-blue-200';
      default: return 'bg-gray-50 border-gray-200';
    }
  };

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'breakdown': return <AlertTriangle className="w-4 h-4 text-red-600" />;
      case 'overdue': return <Clock className="w-4 h-4 text-orange-600" />;
      case 'due-soon': return <Calendar className="w-4 h-4 text-blue-600" />;
      case 'spare-shortage': return <Package className="w-4 h-4 text-yellow-600" />;
      default: return <Wrench className="w-4 h-4 text-gray-600" />;
    }
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Maintenance Dashboard</h1>
            <p className="text-sm text-gray-500 mt-1">Equipment status and maintenance overview</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => router.push('/production/maintenance/preventive')}
          >
            Preventive Schedule
          </Button>
          <Button
            variant="outline"
            onClick={() => router.push('/production/maintenance/requests')}
          >
            New Request
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Operational</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{operational}/{totalEquipment}</p>
              <p className="text-xs text-gray-600 mt-1">{((operational/(totalEquipment || 1))*100).toFixed(0)}% uptime</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Breakdown</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{breakdown}</p>
              <p className="text-xs text-gray-600 mt-1">Requires immediate attention</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Utilization</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgUtilization.toFixed(0)}%</p>
              <p className="text-xs text-gray-600 mt-1">Across all equipment</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Overdue Maintenance</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{overdueMaintenance}</p>
              <p className="text-xs text-gray-600 mt-1">Action required</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Maintenance Alerts */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-orange-600" />
          Active Maintenance Alerts ({maintenanceAlerts.length})
        </h3>
        <div className="space-y-2">
          {maintenanceAlerts.map((alert) => (
            <div key={alert.id} className={`p-3 border-2 rounded-lg ${getAlertSeverityColor(alert.severity)}`}>
              <div className="flex items-start gap-3">
                <div>{getAlertIcon(alert.alertType)}</div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-gray-900">{alert.equipmentCode}</span>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getCriticalityColor(alert.severity)}`}>
                      {alert.severity}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
                      {alert.alertType}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 mb-2">{alert.message}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span>Equipment: {alert.equipmentName}</span>
                    <span>Due: {alert.dueDate}</span>
                    {alert.assignedTo && <span>Assigned: {alert.assignedTo}</span>}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Equipment Status Filter */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-gray-400" />
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Equipment</option>
            <option value="operational">Operational</option>
            <option value="maintenance">Under Maintenance</option>
            <option value="breakdown">Breakdown</option>
            <option value="idle">Idle</option>
          </select>
        </div>
      </div>

      {/* Equipment Status Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredEquipment.map((equipment) => (
          <div key={equipment.id} className={`bg-white rounded-lg border-2 p-3 ${getStatusColor(equipment.status)}`}>
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-sm font-semibold text-gray-900">{equipment.equipmentCode}</h3>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(equipment.status)}`}>
                    {equipment.status}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getCriticalityColor(equipment.criticalityLevel)}`}>
                    {equipment.criticalityLevel}
                  </span>
                </div>
                <p className="text-gray-700 font-medium">{equipment.equipmentName}</p>
                <p className="text-sm text-gray-500">{equipment.location}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500">Utilization</p>
                <p className="text-xl font-semibold text-gray-900">{equipment.utilization}%</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="text-xs text-gray-500">Last Maintenance</p>
                <p className="text-sm font-semibold text-gray-900">{equipment.lastMaintenance}</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-xs text-blue-600">Next Maintenance</p>
                <p className="text-sm font-semibold text-blue-900">{equipment.nextMaintenance}</p>
                <p className={`text-xs ${equipment.daysUntilMaintenance < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                  {equipment.daysUntilMaintenance < 0 ? `${Math.abs(equipment.daysUntilMaintenance)} days overdue` : `in ${equipment.daysUntilMaintenance} days`}
                </p>
              </div>
              <div className="p-3 bg-green-50 rounded-lg">
                <p className="text-xs text-green-600">MTBF</p>
                <p className="text-sm font-semibold text-green-900">{equipment.mtbf}h</p>
              </div>
              <div className="p-3 bg-yellow-50 rounded-lg">
                <p className="text-xs text-yellow-600">MTTR</p>
                <p className="text-sm font-semibold text-yellow-900">{equipment.mttr}h</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-200">
              <div className="text-sm">
                <span className="text-gray-500">Breakdowns:</span>
                <span className="font-semibold text-red-600 ml-1">{equipment.breakdownCount}</span>
              </div>
              <div className="text-sm">
                <span className="text-gray-500">Maintenance Cost:</span>
                <span className="font-semibold text-orange-600 ml-1">{compactMoney(Number(equipment.maintenanceCost) || 0, equipment.currency)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Links */}
      <div className="mt-3 grid grid-cols-1 md:grid-cols-4 gap-2">
        <button
          onClick={() => router.push('/production/maintenance/preventive')}
          className="p-4 bg-white border-2 border-gray-200 rounded-lg hover:bg-blue-50 transition-colors text-left"
        >
          <Calendar className="w-4 h-4 text-blue-600 mb-2" />
          <p className="font-semibold text-gray-900">Preventive Schedule</p>
          <p className="text-sm text-gray-500">View maintenance calendar</p>
        </button>
        <button
          onClick={() => router.push('/production/maintenance/requests')}
          className="p-4 bg-white border-2 border-gray-200 rounded-lg hover:bg-orange-50 transition-colors text-left"
        >
          <Wrench className="w-4 h-4 text-orange-600 mb-2" />
          <p className="font-semibold text-gray-900">Maintenance Requests</p>
          <p className="text-sm text-gray-500">Create or view requests</p>
        </button>
        <button
          onClick={() => router.push('/production/maintenance/history')}
          className="p-4 bg-white border-2 border-gray-200 rounded-lg hover:bg-green-50 transition-colors text-left"
        >
          <Clock className="w-4 h-4 text-green-600 mb-2" />
          <p className="font-semibold text-gray-900">Maintenance History</p>
          <p className="text-sm text-gray-500">View past maintenance</p>
        </button>
        <button
          onClick={() => router.push('/production/maintenance/spares')}
          className="p-4 bg-white border-2 border-gray-200 rounded-lg hover:bg-purple-50 transition-colors text-left"
        >
          <Package className="w-4 h-4 text-purple-600 mb-2" />
          <p className="font-semibold text-gray-900">Spare Parts</p>
          <p className="text-sm text-gray-500">Manage inventory</p>
        </button>
      </div>
    </div>
  );
}
