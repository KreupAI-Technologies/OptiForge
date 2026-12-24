'use client'

import { DataGrid } from '@/components/data-grid';
import { useState, useEffect } from 'react'
import { AlertTriangle, CheckCircle, Target, Zap } from 'lucide-react';
import { SlaPolicyService, type SlaPolicyRecord, type SlaDashboardRecord } from '@/services/support.service'

export type SLAStatus = 'met' | 'at-risk' | 'breached';
export type Priority = 'critical' | 'high' | 'medium' | 'low';

export interface SLAPolicy {
  id: string;
  name: string;
  priority: Priority;
  firstResponseTime: number;
  resolutionTime: number;
  complianceRate: number;
  activeTickets: number;
}

const COMPANY_ID = 'company-1';

function normalizePriority(p?: string): Priority {
  const v = (p || '').toLowerCase();
  if (v === 'critical' || v === 'high' || v === 'medium' || v === 'low') return v;
  return 'medium';
}

export default function SLAAutomation() {
  const [policies, setPolicies] = useState<SLAPolicy[]>([]);
  const [dashboard, setDashboard] = useState<SlaDashboardRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [policyRows, dash] = await Promise.all([
          SlaPolicyService.getPolicies(COMPANY_ID),
          SlaPolicyService.getDashboard(COMPANY_ID),
        ]);
        if (cancelled) return;
        const mapped: SLAPolicy[] = (Array.isArray(policyRows) ? policyRows : []).map((p: SlaPolicyRecord) => ({
          id: p.id,
          name: p.slaName,
          priority: normalizePriority(p.priority),
          firstResponseTime: Number(p.firstResponseMinutes) || 0,
          resolutionTime: Number(p.resolutionMinutes) || 0,
          complianceRate: dash?.complianceRate ?? 0,
          activeTickets: 0,
        }));
        setPolicies(mapped);
        setDashboard(dash ?? null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load SLA data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const getPriorityColor = (priority: Priority) => {
    const colors = {
      critical: 'bg-red-600',
      high: 'bg-orange-600',
      medium: 'bg-yellow-600',
      low: 'bg-green-600'
    };
    return colors[priority];
  };

  const complianceRate = dashboard?.complianceRate ?? 0;

  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h1 className="text-xl font-semibold text-gray-900">
          SLA Automation
        </h1>
        <p className="text-gray-600 mt-1">Automated SLA tracking, escalation, and compliance monitoring</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">
          {error}
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Target className="h-5 w-5 text-blue-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">{loading ? '…' : `${complianceRate.toFixed(1)}%`}</div>
          <div className="text-sm text-gray-600">Compliance (30d)</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <CheckCircle className="h-5 w-5 text-green-600 mb-3" />
          <div className="text-xl font-semibold text-green-600 mb-1">{loading ? '…' : (dashboard?.totalTickets ?? 0)}</div>
          <div className="text-sm text-gray-600">Tickets (30d)</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <AlertTriangle className="h-5 w-5 text-yellow-600 mb-3" />
          <div className="text-xl font-semibold text-yellow-600 mb-1">{loading ? '…' : (dashboard?.breachedTickets ?? 0)}</div>
          <div className="text-sm text-gray-600">Breached</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Zap className="h-5 w-5 text-purple-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">{loading ? '…' : (dashboard?.activePolicies ?? policies.length)}</div>
          <div className="text-sm text-gray-600">Active Policies</div>
        </div>
      </div>

      {/* SLA Policies */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-3 bg-white border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">SLA Policies</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Policy</th>
                <th>Priority</th>
                <th>First Response</th>
                <th>Resolution</th>
                <th>Compliance (30d)</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="text-center text-gray-500">Loading SLA policies…</td>
                </tr>
              )}
              {!loading && policies.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-gray-500">No SLA policies configured</td>
                </tr>
              )}
              {!loading && policies.map((policy) => (
                <tr key={policy.id}>
                  <td className="font-medium text-gray-900">{policy.name}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium text-white ${getPriorityColor(policy.priority)}`}>
                      {(policy.priority ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-900">{policy.firstResponseTime}m</td>
                  <td className="text-gray-900">{policy.resolutionTime / 60}h</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2 w-24">
                        <div className={`h-2 rounded-full ${policy.complianceRate >= 90 ? 'bg-green-600' : 'bg-yellow-600'}`} style={{ width: `${policy.complianceRate}%` }}></div>
                      </div>
                      <span className="font-medium text-gray-900">{policy.complianceRate}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

    </div>
  );
}
