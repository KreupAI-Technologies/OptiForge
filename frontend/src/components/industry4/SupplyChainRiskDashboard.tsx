'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react';

// Types
export type RiskLevel = 'critical' | 'high' | 'medium' | 'low';
export type SourceType = 'sole' | 'single' | 'dual' | 'multi';
export type StockStatus = 'critical' | 'low' | 'adequate' | 'excess';

export interface SupplierRisk {
  id: string;
  supplierName: string;
  category: string;
  sourceType: SourceType;
  riskLevel: RiskLevel;
  riskScore: number; // 0-100
  leadTime: number | null; // days
  onTimeDelivery: number | null; // percentage
  qualityScore: number | null; // percentage
  financialHealth: 'stable' | 'watch' | 'concern' | 'critical';
  geopoliticalRisk: RiskLevel;
  alternativeSuppliers: number;
  lastAssessment: Date;
  issues: string[];
}

export interface BufferStock {
  id: string;
  materialCode: string;
  materialName: string;
  category: string;
  currentStock: number | null;
  bufferLevel: number;
  safetyStock: number;
  maxStock: number;
  unit: string;
  status: StockStatus;
  daysOfSupply: number;
  averageDailyUsage: number;
  lastReplenishment: Date | null;
  nextDelivery: Date | null;
  supplierName: string;
  sourceType: SourceType;
}

export interface RiskAlert {
  id: string;
  type: 'sole_source' | 'single_source' | 'low_stock' | 'critical_stock' | 'delivery_delay' | 'quality_issue' | 'supplier_financial';
  severity: RiskLevel;
  title: string;
  description: string;
  affectedItems: string[];
  recommendedAction: string;
  createdAt: Date;
  acknowledged: boolean;
}

export interface SupplyChainRiskData {
  suppliers: SupplierRisk[];
  bufferStock: BufferStock[];
  alerts: RiskAlert[];
}

interface SupplyChainRiskDashboardProps {
  className?: string;
  /** Risks from /production/resilience/supply-chain-risks. */
  data?: SupplyChainRiskData;
  /** Acknowledges an alert (moves its risk from open to monitoring). */
  onAcknowledgeAlert?: (alert: RiskAlert) => Promise<void>;
}

const SupplyChainRiskDashboard: React.FC<SupplyChainRiskDashboardProps> = ({ className = '', data, onAcknowledgeAlert }) => {
  const [activeView, setActiveView] = useState<'overview' | 'suppliers' | 'inventory' | 'alerts'>('overview');
  const supplierRisks = data?.suppliers ?? [];
  const bufferStock = data?.bufferStock ?? [];
  const riskAlerts = data?.alerts ?? [];
  const [selectedRiskLevel, setSelectedRiskLevel] = useState<RiskLevel | 'all'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const acknowledge = async (alert: RiskAlert) => {
    if (!onAcknowledgeAlert) return;
    setBusy(alert.id);
    setError(null);
    try {
      await onAcknowledgeAlert(alert);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not acknowledge the alert');
    } finally {
      setBusy(null);
    }
  };

  const getRiskColor = (level: RiskLevel): string => {
    switch (level) {
      case 'critical': return '#dc2626';
      case 'high': return '#f59e0b';
      case 'medium': return '#eab308';
      case 'low': return '#22c55e';
    }
  };

  const getSourceTypeLabel = (type: SourceType): string => {
    switch (type) {
      case 'sole': return 'Sole Source';
      case 'single': return 'Single Source';
      case 'dual': return 'Dual Source';
      case 'multi': return 'Multi Source';
    }
  };

  const getSourceTypeColor = (type: SourceType): string => {
    switch (type) {
      case 'sole': return '#dc2626';
      case 'single': return '#f59e0b';
      case 'dual': return '#3b82f6';
      case 'multi': return '#22c55e';
    }
  };

  const getStockStatusColor = (status: StockStatus): string => {
    switch (status) {
      case 'critical': return '#dc2626';
      case 'low': return '#f59e0b';
      case 'adequate': return '#22c55e';
      case 'excess': return '#3b82f6';
    }
  };

  const filteredSuppliers = supplierRisks.filter(s =>
    selectedRiskLevel === 'all' || s.riskLevel === selectedRiskLevel
  );

  const riskSummary = {
    critical: supplierRisks.filter(s => s.riskLevel === 'critical').length,
    high: supplierRisks.filter(s => s.riskLevel === 'high').length,
    medium: supplierRisks.filter(s => s.riskLevel === 'medium').length,
    low: supplierRisks.filter(s => s.riskLevel === 'low').length,
    soleSource: supplierRisks.filter(s => s.sourceType === 'sole').length,
    singleSource: supplierRisks.filter(s => s.sourceType === 'single').length
  };

  const stockSummary = {
    critical: bufferStock.filter(s => s.status === 'critical').length,
    low: bufferStock.filter(s => s.status === 'low').length,
    adequate: bufferStock.filter(s => s.status === 'adequate').length,
    excess: bufferStock.filter(s => s.status === 'excess').length
  };

  const unacknowledgedAlerts = riskAlerts.filter(a => !a.acknowledged).length;

  const renderOverview = () => (
    <div className="space-y-2">
      {/* Risk Summary Cards */}
      <div className="grid grid-cols-4 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Critical Risks</span>
            <div className="w-3 h-3 rounded-full bg-red-500"></div>
          </div>
          <div className="text-xl font-semibold text-red-600">{riskSummary.critical}</div>
          <div className="text-xs text-gray-500 mt-1">Immediate action required</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">High Risks</span>
            <div className="w-3 h-3 rounded-full bg-amber-500"></div>
          </div>
          <div className="text-xl font-semibold text-amber-600">{riskSummary.high}</div>
          <div className="text-xs text-gray-500 mt-1">Monitor closely</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Sole/Single Source</span>
            <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="text-xl font-semibold text-red-600">{riskSummary.soleSource + riskSummary.singleSource}</div>
          <div className="text-xs text-gray-500 mt-1">{riskSummary.soleSource} sole, {riskSummary.singleSource} single</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Active Alerts</span>
            <svg className="w-5 h-5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          </div>
          <div className="text-xl font-semibold text-amber-600">{unacknowledgedAlerts}</div>
          <div className="text-xs text-gray-500 mt-1">Unacknowledged</div>
        </div>
      </div>

      {/* Source Distribution and Stock Levels */}
      <div className="grid grid-cols-2 gap-2">
        {/* Source Type Distribution */}
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Supplier Source Distribution</h3>
          <div className="space-y-2">
            {(['sole', 'single', 'dual', 'multi'] as SourceType[]).map(type => {
              const count = supplierRisks.filter(s => s.sourceType === type).length;
              const percentage = supplierRisks.length ? (count / supplierRisks.length) * 100 : 0;
              return (
                <div key={type}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: getSourceTypeColor(type) }}></div>
                      {getSourceTypeLabel(type)}
                    </span>
                    <span className="font-medium">{count} ({percentage.toFixed(0)}%)</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${percentage}%`, backgroundColor: getSourceTypeColor(type) }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Buffer Stock Status */}
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Buffer Stock Status</h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xl font-semibold text-gray-900">{stockSummary.critical}</div>
              <div className="text-xs text-gray-600">Critical</div>
            </div>
            <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xl font-semibold text-gray-900">{stockSummary.low}</div>
              <div className="text-xs text-gray-600">Low</div>
            </div>
            <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xl font-semibold text-gray-900">{stockSummary.adequate}</div>
              <div className="text-xs text-gray-600">Adequate</div>
            </div>
            <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xl font-semibold text-gray-900">{stockSummary.excess}</div>
              <div className="text-xs text-gray-600">Excess</div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Alerts */}
      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-gray-700">Recent Risk Alerts</h3>
          <button
            onClick={() => setActiveView('alerts')}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            View All →
          </button>
        </div>
        <div className="space-y-2">
          {riskAlerts.slice(0, 3).map(alert => (
            <div
              key={alert.id}
              className={`p-3 rounded-lg border-l-4 ${
                alert.acknowledged ? 'bg-gray-50' : 'bg-white'
              }`}
              style={{ borderLeftColor: getRiskColor(alert.severity) }}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-medium text-sm">{alert.title}</div>
                  <div className="text-xs text-gray-600 mt-1">{alert.description}</div>
                </div>
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getRiskColor(alert.severity) }}
                >
                  {(alert.severity ?? '').toUpperCase()}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderSuppliers = () => (
    <div className="space-y-2">
      {/* Filter */}
      <div className="flex gap-2">
        {(['all', 'critical', 'high', 'medium', 'low'] as const).map(level => (
          <button
            key={level}
            onClick={() => setSelectedRiskLevel(level)}
            className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
              selectedRiskLevel === level
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {level === 'all' ? 'All' : level.charAt(0).toUpperCase() + level.slice(1)}
          </button>
        ))}
      </div>

      {/* Supplier Risk Cards */}
      <div className="grid grid-cols-2 gap-2">
        {filteredSuppliers.map(supplier => (
          <div
            key={supplier.id}
            className="bg-white border border-gray-200 rounded-lg p-3"
          >
            <div className="flex justify-between items-start mb-2">
              <div>
                <h4 className="font-semibold text-gray-800">{supplier.supplierName}</h4>
                <p className="text-xs text-gray-500">{supplier.category}</p>
              </div>
              <div className="flex gap-2">
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getSourceTypeColor(supplier.sourceType) }}
                >
                  {getSourceTypeLabel(supplier.sourceType)}
                </span>
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getRiskColor(supplier.riskLevel) }}
                >
                  Risk: {supplier.riskScore}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 mb-2 text-center">
              <div className="bg-gray-50 rounded p-2">
                <div className="text-base font-semibold text-gray-800">{supplier.leadTime != null ? `${supplier.leadTime}d` : '—'}</div>
                <div className="text-xs text-gray-500">Lead Time</div>
              </div>
              <div className="bg-gray-50 rounded p-2">
                <div className="text-base font-semibold text-gray-800">{supplier.onTimeDelivery != null ? `${supplier.onTimeDelivery}%` : '—'}</div>
                <div className="text-xs text-gray-500">On-Time</div>
              </div>
              <div className="bg-gray-50 rounded p-2">
                <div className="text-base font-semibold text-gray-800">{supplier.qualityScore != null ? `${supplier.qualityScore}%` : '—'}</div>
                <div className="text-xs text-gray-500">Quality</div>
              </div>
              <div className="bg-gray-50 rounded p-2">
                <div className="text-base font-semibold text-gray-800">{supplier.alternativeSuppliers}</div>
                <div className="text-xs text-gray-500">Alternatives</div>
              </div>
            </div>

            {(supplier.issues ?? []).length > 0 && (
              <div className="border-t pt-3">
                <div className="text-xs font-medium text-gray-600 mb-1">Issues:</div>
                <div className="flex flex-wrap gap-1">
                  {(supplier.issues ?? []).map((issue, idx) => (
                    <span key={idx} className="px-2 py-0.5 bg-red-50 text-red-700 text-xs rounded">
                      {issue}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderInventory = () => (
    <div className="space-y-2">
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <DataGrid emptyText={null}>
          <thead>
            <tr>
              <th>Material</th>
              <th className="text-center">Status</th>
              <th className="text-center">Current Stock</th>
              <th className="text-center">Buffer Level</th>
              <th className="text-center">Days Supply</th>
              <th className="text-center">Source Type</th>
              <th className="text-center">Next Delivery</th>
            </tr>
          </thead>
          <tbody>
            {bufferStock.map(item => (
              <tr key={item.id} className="border-t">
                <td>
                  <div className="font-medium">{item.materialName}</div>
                  <div className="text-xs text-gray-500">{item.materialCode}</div>
                </td>
                <td className="text-center">
                  <span
                    className="px-2 py-1 rounded text-xs font-medium text-white"
                    style={{ backgroundColor: getStockStatusColor(item.status) }}
                  >
                    {(item.status ?? '').toUpperCase()}
                  </span>
                </td>
                <td className="text-center">
                  <div className="font-medium">{item.currentStock != null ? `${(item.currentStock ?? 0).toLocaleString()} ${item.unit}` : '—'}</div>
                  <div className="w-full h-1.5 bg-gray-200 rounded-full mt-1">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${item.currentStock != null && item.maxStock ? Math.min((item.currentStock / item.maxStock) * 100, 100) : 0}%`,
                        backgroundColor: getStockStatusColor(item.status)
                      }}
                    ></div>
                  </div>
                </td>
                <td className="text-center">
                  {(item.bufferLevel ?? 0).toLocaleString()} {item.unit}
                </td>
                <td className="text-center">
                  <span className={`font-medium ${item.daysOfSupply < 14 ? 'text-red-600' : 'text-gray-800'}`}>
                    {item.daysOfSupply} days
                  </span>
                </td>
                <td className="text-center">
                  <span
                    className="px-2 py-1 rounded text-xs font-medium"
                    style={{
                      backgroundColor: `${getSourceTypeColor(item.sourceType)}20`,
                      color: getSourceTypeColor(item.sourceType)
                    }}
                  >
                    {getSourceTypeLabel(item.sourceType)}
                  </span>
                </td>
                <td className="text-center">
                  {item.nextDelivery
                    ? item.nextDelivery.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                    : <span className="text-gray-400">Not scheduled</span>
                  }
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>
    </div>
  );

  const renderAlerts = () => (
    <div className="space-y-2">
      {riskAlerts.map(alert => (
        <div
          key={alert.id}
          className={`bg-white border border-gray-200 rounded-lg p-3 border-l-4 ${
            alert.acknowledged ? 'opacity-60' : ''
          }`}
          style={{ borderLeftColor: getRiskColor(alert.severity) }}
        >
          <div className="flex justify-between items-start mb-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-gray-800">{alert.title}</h4>
                {alert.acknowledged && (
                  <span className="px-2 py-0.5 bg-gray-200 text-gray-600 text-xs rounded">Acknowledged</span>
                )}
              </div>
              <p className="text-sm text-gray-600 mt-1">{alert.description}</p>
            </div>
            <span
              className="px-2 py-1 rounded text-xs font-medium text-white"
              style={{ backgroundColor: getRiskColor(alert.severity) }}
            >
              {(alert.severity ?? '').toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-2">
            <div>
              <div className="text-xs font-medium text-gray-500 mb-1">Affected Items</div>
              <div className="flex flex-wrap gap-1">
                {(alert.affectedItems ?? []).map((item, idx) => (
                  <span key={idx} className="px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded">
                    {item}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-gray-500 mb-1">Recommended Action</div>
              <p className="text-sm text-gray-700">{alert.recommendedAction}</p>
            </div>
          </div>

          <div className="flex justify-between items-center pt-3 border-t">
            <span className="text-xs text-gray-500">
              Created: {alert.createdAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} {alert.createdAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </span>
            {!alert.acknowledged && onAcknowledgeAlert && (
              <Button
                size="sm"
                onClick={() => acknowledge(alert)}
                disabled={busy === alert.id}
              >
                Acknowledge
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className={`bg-gray-50 rounded-lg p-3 ${className}`}>
      {error && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}
      <div className="flex justify-between items-center mb-2">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Supply Chain Risk Dashboard</h2>
          <p className="text-sm text-gray-600">Monitor supply chain vulnerabilities and buffer stock levels</p>
        </div>
        <div className="flex gap-2">
          {(['overview', 'suppliers', 'inventory', 'alerts'] as const).map(view => (
            <button
              key={view}
              onClick={() => setActiveView(view)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeView === view
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {view.charAt(0).toUpperCase() + view.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {activeView === 'overview' && renderOverview()}
      {activeView === 'suppliers' && renderSuppliers()}
      {activeView === 'inventory' && renderInventory()}
      {activeView === 'alerts' && renderAlerts()}
    </div>
  );
};

export default SupplyChainRiskDashboard;
