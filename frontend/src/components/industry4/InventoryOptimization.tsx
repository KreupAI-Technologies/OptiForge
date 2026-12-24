'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Package,
  AlertTriangle,
  Banknote,
  ShoppingCart,
  Brain,
  RefreshCw,
  Download,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Boxes,
  Target,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { exportToCsv } from '@/lib/export';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

// ============================================================================
// Types
// ============================================================================

export type ReorderUrgency = 'critical' | 'high' | 'medium' | 'low' | 'none';
export type InventoryStatus = 'stockout' | 'critical' | 'low' | 'optimal' | 'excess';
export type AIConfidence = 'high' | 'medium' | 'low';

export interface DemandForecast {
  period: string;
  predicted: number;
  lower: number;
  upper: number;
}

export interface CostImpact {
  holdingCost: number;
  stockoutCost: number;
  orderingCost: number;
  totalCost: number;
  potentialSavings: number;
}

export interface ReorderSuggestion {
  id: string;
  itemId: string;
  itemName: string;
  category: string;
  currentStock: number;
  reorderPoint: number;
  safetyStock: number;
  eoq: number;
  suggestedQuantity: number;
  suggestedDate: string;
  urgency: ReorderUrgency;
  status: InventoryStatus;
  leadTimeDays: number;
  unitCost: number;
  demandForecast: DemandForecast[];
  costImpact: CostImpact;
  aiRationale: string;
  confidence: AIConfidence;
  daysToStockout: number;
  preferredVendor: string;
  alternativeVendors: string[]; currency?: string;
}

export interface InventoryMetrics {
  totalValue: number;
  turnoverRate: number;
  fillRate: number;
  stockoutRate: number;
  excessValue: number;
  potentialSavings: number;
}

export interface InventoryOptimizationProps {
  onReorderClick?: (suggestion: ReorderSuggestion) => void;
  onApproveReorder?: (suggestionId: string) => void;
  onDismissSuggestion?: (suggestionId: string) => void;
  /** Real reorder suggestions and metrics. When given, no mock data is shown. */
  data: ReorderSuggestion[];
  metrics?: InventoryMetrics;
}

// ============================================================================
// Helper Functions
// ============================================================================

const getUrgencyColor = (urgency: ReorderUrgency) => {
  switch (urgency) {
    case 'critical':
      return 'bg-red-500';
    case 'high':
      return 'bg-orange-500';
    case 'medium':
      return 'bg-amber-500';
    case 'low':
      return 'bg-blue-500';
    case 'none':
      return 'bg-gray-400';
  }
};

const getUrgencyBgColor = (urgency: ReorderUrgency) => {
  switch (urgency) {
    case 'critical':
      return 'bg-red-100 dark:bg-red-900/30 border-red-300 dark:border-red-700';
    case 'high':
      return 'bg-orange-100 dark:bg-orange-900/30 border-orange-300 dark:border-orange-700';
    case 'medium':
      return 'bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700';
    case 'low':
      return 'bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700';
    case 'none':
      return 'bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-600';
  }
};

const getStatusColor = (status: InventoryStatus) => {
  switch (status) {
    case 'stockout':
      return 'text-red-600';
    case 'critical':
      return 'text-red-500';
    case 'low':
      return 'text-orange-500';
    case 'optimal':
      return 'text-green-500';
    case 'excess':
      return 'text-purple-500';
  }
};

// ============================================================================
// Metrics Dashboard Component
// ============================================================================

function MetricsDashboard({ metrics }: { metrics: InventoryMetrics }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-6 gap-2 mb-2">
      <Card>
        <CardContent className="pt-3">
          <div className="flex items-center gap-3">
            <Banknote className="w-5 h-5 text-green-500" />
            <div>
              <p className="text-xl font-semibold">{compactMoney(Number(metrics.totalValue) || 0)}</p>
              <p className="text-xs text-gray-500">Total Value</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-3">
          <div className="flex items-center gap-3">
            <RefreshCw className="w-5 h-5 text-blue-500" />
            <div>
              <p className="text-xl font-semibold">{metrics.turnoverRate}x</p>
              <p className="text-xs text-gray-500">Turnover Rate</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-3">
          <div className="flex items-center gap-3">
            <Target className="w-5 h-5 text-indigo-500" />
            <div>
              <p className="text-xl font-semibold text-green-600">{metrics.fillRate}%</p>
              <p className="text-xs text-gray-500">Fill Rate</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            <div>
              <p className="text-xl font-semibold text-red-600">{metrics.stockoutRate}%</p>
              <p className="text-xs text-gray-500">Stockout Rate</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-3">
          <div className="flex items-center gap-3">
            <Boxes className="w-5 h-5 text-purple-500" />
            <div>
              <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(metrics.excessValue) || 0)}</p>
              <p className="text-xs text-gray-500">Excess Value</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-3">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <div>
              <p className="text-xl font-semibold text-green-600">{compactMoney(Number(metrics.potentialSavings) || 0)}</p>
              <p className="text-xs text-gray-500">Potential Savings</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Demand Forecast Chart Component
// ============================================================================

function DemandForecastChart({ forecast }: { forecast: DemandForecast[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx || forecast.length === 0) return;

    const width = canvas.width;
    const height = canvas.height;
    const padding = 20;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Find max value for scaling
    const maxValue = Math.max(...forecast.map(f => f.upper)) * 1.1;

    // Draw confidence interval
    ctx.beginPath();
    ctx.fillStyle = 'rgba(99, 102, 241, 0.2)';
    forecast.forEach((f, i) => {
      const x = padding + (i / (forecast.length - 1)) * chartWidth;
      const y = height - padding - (f.upper / maxValue) * chartHeight;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    [...forecast].reverse().forEach((f, i) => {
      const x = padding + ((forecast.length - 1 - i) / (forecast.length - 1)) * chartWidth;
      const y = height - padding - (f.lower / maxValue) * chartHeight;
      ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();

    // Draw predicted line
    ctx.beginPath();
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    forecast.forEach((f, i) => {
      const x = padding + (i / (forecast.length - 1)) * chartWidth;
      const y = height - padding - (f.predicted / maxValue) * chartHeight;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Draw points
    forecast.forEach((f, i) => {
      const x = padding + (i / (forecast.length - 1)) * chartWidth;
      const y = height - padding - (f.predicted / maxValue) * chartHeight;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#6366f1';
      ctx.fill();
    });
  }, [forecast]);

  return (
    <canvas ref={canvasRef} width={200} height={80} className="w-full h-20" />
  );
}

// ============================================================================
// Inventory Level Bar Component
// ============================================================================

function InventoryLevelBar({ suggestion }: { suggestion: ReorderSuggestion }) {
  const maxLevel = Math.max(suggestion.currentStock, suggestion.reorderPoint * 2, suggestion.eoq);
  const stockPercent = (suggestion.currentStock / maxLevel) * 100;
  const reorderPercent = (suggestion.reorderPoint / maxLevel) * 100;
  const safetyPercent = (suggestion.safetyStock / maxLevel) * 100;

  return (
    <div className="relative h-6 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
      {/* Safety stock zone */}
      <div
        className="absolute h-full bg-red-200 dark:bg-red-900/50"
        style={{ width: `${safetyPercent}%` }}
      />

      {/* Current stock bar */}
      <div
        className={`absolute h-full rounded-full ${
          suggestion.status === 'stockout' ? 'bg-red-500' :
          suggestion.status === 'critical' ? 'bg-red-400' :
          suggestion.status === 'low' ? 'bg-orange-400' :
          suggestion.status === 'optimal' ? 'bg-green-500' : 'bg-purple-500'
        }`}
        style={{ width: `${stockPercent}%` }}
      />

      {/* Reorder point marker */}
      <div
        className="absolute h-full w-0.5 bg-amber-600"
        style={{ left: `${reorderPercent}%` }}
      />

      {/* Labels */}
      <div className="absolute inset-0 flex items-center justify-between px-2 text-xs font-medium">
        <span className="text-white">{suggestion.currentStock}</span>
        <span className="text-gray-600 dark:text-gray-300">ROP: {suggestion.reorderPoint}</span>
      </div>
    </div>
  );
}

// ============================================================================
// Suggestion Card Component
// ============================================================================

function SuggestionCard({
  suggestion,
  onReorderClick,
  onApprove,
  onDismiss,
}: {
  suggestion: ReorderSuggestion;
  onReorderClick?: (suggestion: ReorderSuggestion) => void;
  onApprove?: (id: string) => void;
  onDismiss?: (id: string) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(suggestion.urgency === 'critical');

  return (
    <Card className={`border ${getUrgencyBgColor(suggestion.urgency)}`}>
      <CardContent className="p-3">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-2">
            <div className={`p-2 rounded-lg ${getUrgencyColor(suggestion.urgency)}`}>
              {suggestion.status === 'stockout' ? (
                <AlertTriangle className="w-4 h-4 text-white" />
              ) : suggestion.status === 'excess' ? (
                <Boxes className="w-4 h-4 text-white" />
              ) : (
                <Package className="w-4 h-4 text-white" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4
                  className="font-semibold text-gray-900 dark:text-white cursor-pointer hover:text-blue-600 transition-colors"
                  onClick={() => onReorderClick?.(suggestion)}
                >
                  {suggestion.itemName}
                </h4>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${getUrgencyColor(suggestion.urgency)} text-white`}>
                  {(suggestion.urgency ?? '').toUpperCase()}
                </span>
              </div>
              <p className="text-sm text-gray-500">{suggestion.itemId} • {suggestion.category}</p>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Vendor: <span className="font-medium">{suggestion.preferredVendor}</span>
              </p>
            </div>
          </div>

          <div className="text-right">
            {suggestion.suggestedQuantity > 0 ? (
              <>
                <p className="text-xl font-semibold text-gray-900">{suggestion.suggestedQuantity}</p>
                <p className="text-xs text-gray-500">Suggested Qty</p>
                <p className="text-sm font-medium mt-1">
                  {currencySign(suggestion.currency)}{(suggestion.suggestedQuantity * suggestion.unitCost).toLocaleString()}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-purple-600">No Reorder Needed</p>
                <p className="text-xs text-gray-500">Excess Stock</p>
              </>
            )}
          </div>
        </div>

        {/* Inventory Level Bar */}
        <div className="mt-3">
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>Current Stock</span>
            <span className={getStatusColor(suggestion.status)}>
              {suggestion.daysToStockout > 0 ? `${suggestion.daysToStockout} days to stockout` : 'STOCKOUT'}
            </span>
          </div>
          <InventoryLevelBar suggestion={suggestion} />
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-4 gap-2 mt-3 text-sm">
          <div>
            <p className="text-gray-500 text-xs">Lead Time</p>
            <p className="font-semibold">{suggestion.leadTimeDays} days</p>
          </div>
          <div>
            <p className="text-gray-500 text-xs">Unit Cost</p>
            <p className="font-semibold">{currencySign(suggestion.currency)}{suggestion.unitCost}</p>
          </div>
          <div>
            <p className="text-gray-500 text-xs">EOQ</p>
            <p className="font-semibold">{suggestion.eoq}</p>
          </div>
          <div>
            <p className="text-gray-500 text-xs">Savings</p>
            <p className={`font-semibold ${suggestion.costImpact.potentialSavings > 0 ? 'text-green-600' : 'text-red-600'}`}>
              {currencySign(suggestion.currency)}{Math.abs(suggestion.costImpact.potentialSavings).toLocaleString()}
              {suggestion.costImpact.potentialSavings > 0 ? (
                <ArrowDownRight className="w-3 h-3 inline ml-1" />
              ) : (
                <ArrowUpRight className="w-3 h-3 inline ml-1" />
              )}
            </p>
          </div>
        </div>

        {/* AI Rationale */}
        <div className="mt-3 p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-start gap-2">
            <Brain className="w-4 h-4 text-indigo-500 mt-0.5 flex-shrink-0" />
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-medium text-indigo-600">AI Recommendation</span>
                <span className={`px-1.5 py-0.5 rounded text-xs ${
                  suggestion.confidence === 'high' ? 'bg-green-100 text-green-700' :
                  suggestion.confidence === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-700'
                }`}>
                  {suggestion.confidence} confidence
                </span>
              </div>
              <p className="text-sm text-gray-700 dark:text-gray-300">{suggestion.aiRationale}</p>
            </div>
          </div>
        </div>

        {/* Expanded Details */}
        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Demand Forecast */}
              <div>
                <h5 className="text-sm font-medium mb-2">Demand Forecast</h5>
                <DemandForecastChart forecast={suggestion.demandForecast} />
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  {(suggestion.demandForecast ?? []).map(f => (
                    <span key={f.period}>{f.period}</span>
                  ))}
                </div>
              </div>

              {/* Cost Impact */}
              <div>
                <h5 className="text-sm font-medium mb-2">Cost Impact Analysis</h5>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Holding Cost</span>
                    <span>{currencySign(suggestion.currency)}{(suggestion.costImpact.holdingCost ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Stockout Cost</span>
                    <span className="text-red-600">{currencySign(suggestion.currency)}{(suggestion.costImpact.stockoutCost ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Ordering Cost</span>
                    <span>{currencySign(suggestion.currency)}{(suggestion.costImpact.orderingCost ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t font-medium">
                    <span>Total Cost</span>
                    <span>{currencySign(suggestion.currency)}{(suggestion.costImpact.totalCost ?? 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Alternative Vendors */}
            {(suggestion.alternativeVendors ?? []).length > 0 && (
              <div className="mt-3">
                <h5 className="text-sm font-medium mb-2">Alternative Vendors</h5>
                <div className="flex flex-wrap gap-2">
                  {(suggestion.alternativeVendors ?? []).map(vendor => (
                    <span key={vendor} className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-xs">
                      {vendor}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
          >
            {isExpanded ? 'Show Less' : 'Show More'}
            <ChevronRight className={`w-4 h-4 ml-1 ${isExpanded ? 'rotate-90' : ''}`} />
          </Button>

          {suggestion.suggestedQuantity > 0 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onDismiss?.(suggestion.id)}
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                className={suggestion.urgency === 'critical' ? 'bg-red-600 hover:bg-red-700' : ''}
                onClick={() => onApprove?.(suggestion.id)}
              >
                <ShoppingCart className="w-4 h-4 mr-2" />
                Approve Reorder
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Main Component
// ============================================================================

export function InventoryOptimization({
  onReorderClick,
  onApproveReorder,
  onDismissSuggestion,
  data,
  metrics: metricsProp,
}: InventoryOptimizationProps) {
  const [suggestions, setSuggestions] = useState<ReorderSuggestion[]>([]);
  const [metrics, setMetrics] = useState<InventoryMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filterUrgency, setFilterUrgency] = useState<ReorderUrgency | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  useEffect(() => {
    setSuggestions(data);
    setMetrics(metricsProp ?? null);
    setIsLoading(false);
  }, [data, metricsProp]);

  const categories = useMemo(() => {
    const cats = new Set(suggestions.map(s => s.category));
    return Array.from(cats);
  }, [suggestions]);

  const filteredSuggestions = useMemo(() => {
    let result = [...suggestions];

    if (filterUrgency !== 'all') {
      result = result.filter(s => s.urgency === filterUrgency);
    }

    if (filterCategory !== 'all') {
      result = result.filter(s => s.category === filterCategory);
    }

    // Sort by urgency
    const urgencyOrder = { critical: 0, high: 1, medium: 2, low: 3, none: 4 };
    result.sort((a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency]);

    return result;
  }, [suggestions, filterUrgency, filterCategory]);

  if (isLoading || !metrics) {
    return (
      <Card>
        <CardContent className="h-[400px] flex items-center justify-center">
          <RefreshCw className="w-5 h-5 animate-spin text-gray-400" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-indigo-600" />
              AI-Driven Inventory Optimization
            </CardTitle>

            <div className="flex items-center gap-3">
              <select
                value={filterUrgency}
                onChange={e => setFilterUrgency(e.target.value as ReorderUrgency | 'all')}
                className="h-8 dark:bg-gray-800 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Urgencies</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="none">No Action</option>
              </select>

              <select
                value={filterCategory}
                onChange={e => setFilterCategory(e.target.value)}
                className="h-8 dark:bg-gray-800 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Categories</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  exportToCsv('reorder-suggestions', filteredSuggestions.map(s => ({
                    item: s.itemName,
                    category: s.category,
                    currentStock: s.currentStock,
                    reorderPoint: s.reorderPoint,
                    suggestedQuantity: s.suggestedQuantity,
                    urgency: s.urgency,
                    daysToStockout: s.daysToStockout,
                    preferredVendor: s.preferredVendor,
                  })))
                }
              >
                <Download className="w-4 h-4 mr-2" />
                Export
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <MetricsDashboard metrics={metrics} />
        </CardContent>
      </Card>

      {/* Summary Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
        {(['critical', 'high', 'medium', 'low'] as ReorderUrgency[]).map(urgency => {
          const count = suggestions.filter(s => s.urgency === urgency).length;
          const totalValue = suggestions
            .filter(s => s.urgency === urgency)
            .reduce((sum, s) => sum + (s.suggestedQuantity * s.unitCost), 0);

          return (
            <Card
              key={urgency}
              className={`cursor-pointer ${
                filterUrgency === urgency ? 'ring-2 ring-indigo-500' : ''
              }`}
              onClick={() => setFilterUrgency(filterUrgency === urgency ? 'all' : urgency)}
            >
              <CardContent className="pt-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500 capitalize">{urgency} Priority</p>
                    <p className="text-xl font-semibold">{count}</p>
                    <p className="text-sm text-gray-500">{compactMoney(totalValue, sharedCurrency(suggestions))} value</p>
                  </div>
                  <div className={`w-4 h-4 rounded-full ${getUrgencyColor(urgency)}`} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Suggestions List */}
      <div className="space-y-2">
        {filteredSuggestions.map(suggestion => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            onReorderClick={onReorderClick}
            onApprove={onApproveReorder}
            onDismiss={onDismissSuggestion}
          />
        ))}
      </div>

      {filteredSuggestions.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            No suggestions match the selected filters
          </CardContent>
        </Card>
      )}
    </div>
  );
}
