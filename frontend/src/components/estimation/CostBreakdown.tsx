'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useState } from 'react';
import {
  Banknote,
  Package,
  Users,
  Truck,
  Wrench,
  Zap,
  TrendingUp,
  TrendingDown,
  Download,
  Edit,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle,
  Info,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

export type CostCategory = 'material' | 'labor' | 'equipment' | 'overhead' | 'subcontractor' | 'shipping' | 'other';

export interface CostLineItem {
  id: string;
  category: CostCategory;
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  notes?: string;
  vendor?: string;
  leadTime?: number; currency?: string;
}

export interface CostCategorySummary {
  category: CostCategory;
  totalCost: number;
  percentage: number;
  itemCount: number;
  variance?: number; // Variance from budget or historical
  status: 'normal' | 'warning' | 'critical';
}

export interface CostBreakdownData {
  id: string;
  estimateId: string;
  estimateName: string;
  totalCost: number;
  targetMargin: number;
  suggestedPrice: number;
  lineItems: CostLineItem[];
  categorySummary: CostCategorySummary[];
  contingency: number;
  contingencyAmount: number;
  lastUpdated: string;
  updatedBy: string; currency?: string;
}

export interface CostBreakdownProps {
  data: CostBreakdownData;
  onAddLineItem?: () => void;
  onEditLineItem?: (itemId: string) => void;
  onDeleteLineItem?: (itemId: string) => void;
  onUpdateMargin?: (margin: number) => void;
  onUpdateContingency?: (contingency: number) => void;
  onExport?: () => void;
  onViewDetails?: (category: CostCategory) => void;
  editable?: boolean;
  className?: string;
}

export const CostBreakdown: React.FC<CostBreakdownProps> = ({
  data,
  onAddLineItem,
  onEditLineItem,
  onDeleteLineItem,
  onUpdateMargin,
  onUpdateContingency,
  onExport,
  onViewDetails,
  editable = false,
  className = '',
}) => {
  const [expandedCategories, setExpandedCategories] = useState<Set<CostCategory>>(new Set());
  const [viewMode, setViewMode] = useState<'summary' | 'detailed'>('summary');

  const getCategoryConfig = (category: CostCategory) => {
    switch (category) {
      case 'material':
        return { icon: Package, color: 'text-blue-600', bg: 'bg-blue-50', label: 'Material' };
      case 'labor':
        return { icon: Users, color: 'text-green-600', bg: 'bg-green-50', label: 'Labor' };
      case 'equipment':
        return { icon: Wrench, color: 'text-purple-600', bg: 'bg-purple-50', label: 'Equipment' };
      case 'overhead':
        return { icon: Zap, color: 'text-orange-600', bg: 'bg-orange-50', label: 'Overhead' };
      case 'subcontractor':
        return { icon: Users, color: 'text-indigo-600', bg: 'bg-indigo-50', label: 'Subcontractor' };
      case 'shipping':
        return { icon: Truck, color: 'text-cyan-600', bg: 'bg-cyan-50', label: 'Shipping' };
      case 'other':
        return { icon: Banknote, color: 'text-gray-600', bg: 'bg-gray-50', label: 'Other' };
    }
  };

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'normal':
        return { icon: CheckCircle, color: 'text-green-600', label: 'On Budget' };
      case 'warning':
        return { icon: AlertCircle, color: 'text-yellow-600', label: 'Near Limit' };
      case 'critical':
        return { icon: AlertCircle, color: 'text-red-600', label: 'Over Budget' };
      default:
        return { icon: Info, color: 'text-gray-600', label: 'Unknown' };
    }
  };

  const toggleCategory = (category: CostCategory) => {
    setExpandedCategories((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(category)) {
        newSet.delete(category);
      } else {
        newSet.add(category);
      }
      return newSet;
    });
  };

  const totalCostWithContingency = data.totalCost + data.contingencyAmount;
  const marginAmount = totalCostWithContingency * (data.targetMargin / 100);
  const finalPrice = totalCostWithContingency + marginAmount;

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Header Section */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">{data.estimateName}</h1>
            <p className="text-sm text-gray-600">
              Estimate ID: {data.estimateId} • Updated by {data.updatedBy} on{' '}
              {dateTimeText(data.lastUpdated)}
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              onClick={() => setViewMode(viewMode === 'summary' ? 'detailed' : 'summary')}
            >
              {viewMode === 'summary' ? 'Detailed View' : 'Summary View'}
            </Button>
            {onExport && (
              <Button
                onClick={onExport}
              >
                <Download />
                <span>Export</span>
              </Button>
            )}
          </div>
        </div>

        {/* Cost Summary Cards */}
        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <p className="text-sm mb-1">Total Direct Cost</p>
            <p className="text-xl font-semibold">{currencySign(data.currency)}{(data.totalCost ?? 0).toLocaleString()}</p>
          </div>
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <p className="text-sm mb-1">Contingency ({data.contingency}%)</p>
            <p className="text-xl font-semibold">{currencySign(data.currency)}{(data.contingencyAmount ?? 0).toLocaleString()}</p>
          </div>
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <p className="text-sm mb-1">Target Margin ({data.targetMargin}%)</p>
            <p className="text-xl font-semibold">{currencySign(data.currency)}{marginAmount.toLocaleString()}</p>
          </div>
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <p className="text-sm mb-1">Suggested Price</p>
            <p className="text-xl font-semibold">{currencySign(data.currency)}{finalPrice.toLocaleString()}</p>
          </div>
        </div>
      </div>

      {/* Category Summary - Pie Chart View */}
      {viewMode === 'summary' && (
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Cost Distribution by Category</h3>
          <div className="grid grid-cols-2 gap-2">
            {/* Visual Pie Chart Representation */}
            <div className="flex items-center justify-center">
              <div className="relative w-64 h-64">
                {/* Simple stacked bar representation (simplified pie chart) */}
                <div className="grid grid-cols-1 gap-2">
                  {(data.categorySummary ?? []).map((summary) => {
                    const config = getCategoryConfig(summary.category);
                    const CategoryIcon = config.icon;
                    const statusConfig = getStatusConfig(summary.status);

                    return (
                      <div key={summary.category} className="flex items-center space-x-3">
                        <div className="flex-shrink-0 text-gray-400">
                          <CategoryIcon className="h-4 w-4" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-semibold text-gray-900">{config.label}</span>
                            <span className="text-sm font-semibold text-gray-900">
                              {currencySign(data.currency)}{(summary.totalCost ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${(config.bg ?? '').replace('50', '500')}`}
                              style={{ width: `${summary.percentage}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-xs text-gray-600">
                              {Number(summary.percentage ?? 0).toFixed(1)}% • {summary.itemCount} items
                            </span>
                            {summary.variance !== undefined && (
                              <div className="flex items-center text-xs">
                                {summary.variance > 0 ? (
                                  <TrendingUp className={`h-3 w-3 ${statusConfig.color} mr-1`} />
                                ) : (
                                  <TrendingDown className={`h-3 w-3 text-green-600 mr-1`} />
                                )}
                                <span className={statusConfig.color}>
                                  {Math.abs(summary.variance).toFixed(1)}%
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Category Cards */}
            <div className="space-y-2">
              {(data.categorySummary ?? []).map((summary) => {
                const config = getCategoryConfig(summary.category);
                const statusConfig = getStatusConfig(summary.status);
                const StatusIcon = statusConfig.icon;

                return (
                  <div
                    key={summary.category}
                    className={`border-2 rounded-lg p-3 cursor-pointer ${
                      summary.status === 'critical'
                        ? 'border-red-300 bg-red-50'
                        : summary.status === 'warning'
                        ? 'border-yellow-300 bg-yellow-50'
                        : 'border-gray-200 hover:border-blue-400'
                    }`}
                    onClick={() => onViewDetails?.(summary.category)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0 text-gray-400">
                          <config.icon className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-gray-900">{config.label}</h4>
                          <p className="text-xs text-gray-600">{summary.itemCount} line items</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-semibold text-gray-900">{currencySign(data.currency)}{(summary.totalCost ?? 0).toLocaleString()}</p>
                        <div className="flex items-center justify-end space-x-2">
                          <span className="text-xs text-gray-600">{Number(summary.percentage ?? 0).toFixed(1)}%</span>
                          <StatusIcon className={`h-4 w-4 ${statusConfig.color}`} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Detailed Line Items View */}
      {viewMode === 'detailed' && (
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">Cost Line Items</h3>
            {editable && onAddLineItem && (
              <Button
                onClick={onAddLineItem}
              >
                <Plus />
                <span>Add Item</span>
              </Button>
            )}
          </div>

          <div className="divide-y divide-gray-200">
            {(data.categorySummary ?? []).map((summary) => {
              const config = getCategoryConfig(summary.category);
              const isExpanded = expandedCategories.has(summary.category);
              const categoryItems = (data.lineItems ?? []).filter((item) => item.category === summary.category);

              return (
                <div key={summary.category}>
                  {/* Category Header */}
                  <Button
                    variant="ghost"
                    onClick={() => toggleCategory(summary.category)}
                    className="w-full justify-between h-auto py-2 whitespace-normal text-left"
                  >
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${config.bg}`}>
                        <config.icon className={`h-5 w-5 ${config.color}`} />
                      </div>
                      <div className="text-left">
                        <h4 className="text-sm font-semibold text-gray-900">{config.label}</h4>
                        <p className="text-xs text-gray-600">
                          {summary.itemCount} items • {currencySign(data.currency)}{(summary.totalCost ?? 0).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className="text-sm font-semibold text-gray-900">{Number(summary.percentage ?? 0).toFixed(1)}%</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-gray-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-gray-400" />
                      )}
                    </div>
                  </Button>

                  {/* Category Items */}
                  {isExpanded && (
                    <div className="bg-gray-50 px-3 py-2">
                      <DataGrid>
                        <thead>
                          <tr className="text-gray-600">
                            <th className="pb-2">Description</th>
                            <th className="pb-2 text-right">Quantity</th>
                            <th className="pb-2 text-right">Unit</th>
                            <th className="pb-2 text-right">Unit Cost</th>
                            <th className="pb-2 text-right">Total Cost</th>
                            {editable && <th className="pb-2 text-right">Actions</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {categoryItems.map((item) => (
                            <tr key={item.id} className="last:border-0">
                              <td>
                                <div>
                                  <p className="font-semibold text-gray-900">{item.description}</p>
                                  {item.notes && <p className="text-xs text-gray-600 mt-1">{item.notes}</p>}
                                  {item.vendor && (
                                    <p className="text-xs text-blue-600 mt-1">Vendor: {item.vendor}</p>
                                  )}
                                </div>
                              </td>
                              <td className="text-right text-gray-900">{item.quantity}</td>
                              <td className="text-right text-gray-900">{item.unit}</td>
                              <td className="text-right text-gray-900">
                                {currencySign(item.currency)}{(item.unitCost ?? 0).toLocaleString()}
                              </td>
                              <td className="text-right font-semibold text-gray-900">
                                {currencySign(item.currency)}{(item.totalCost ?? 0).toLocaleString()}
                              </td>
                              {editable && (
                                <td className="text-right">
                                  <div className="flex items-center justify-end space-x-2">
                                    {onEditLineItem && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => onEditLineItem(item.id)}
                                        className="h-7 w-7"
                                        title="Edit"
                                      >
                                        <Edit />
                                      </Button>
                                    )}
                                    {onDeleteLineItem && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => onDeleteLineItem(item.id)}
                                        className="text-red-700 h-7 w-7"
                                        title="Delete"
                                      >
                                        <Trash2 />
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </DataGrid>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Price Calculation Summary */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Price Calculation</h3>
        <div className="space-y-2">
          <div className="flex items-center justify-between py-2">
            <span className="text-gray-700">Total Direct Cost</span>
            <span className="text-base font-semibold text-gray-900">{currencySign(data.currency)}{(data.totalCost ?? 0).toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between py-2 border-t border-gray-200">
            <div className="flex items-center space-x-2">
              <span className="text-gray-700">Contingency</span>
              {editable && onUpdateContingency && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onUpdateContingency(data.contingency)}
                  title="Edit Contingency"
                >
                  <Edit />
                </Button>
              )}
            </div>
            <div className="text-right">
              <span className="text-sm text-gray-600 mr-2">({data.contingency}%)</span>
              <span className="text-base font-semibold text-gray-900">
                {currencySign(data.currency)}{(data.contingencyAmount ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between py-2 border-t border-gray-200">
            <span className="text-gray-700 font-semibold">Total Cost with Contingency</span>
            <span className="text-base font-semibold text-gray-900">{currencySign(data.currency)}{totalCostWithContingency.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between py-2 border-t border-gray-200">
            <div className="flex items-center space-x-2">
              <span className="text-gray-700">Target Margin</span>
              {editable && onUpdateMargin && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onUpdateMargin(data.targetMargin)}
                  title="Edit Margin"
                >
                  <Edit />
                </Button>
              )}
            </div>
            <div className="text-right">
              <span className="text-sm text-gray-600 mr-2">({data.targetMargin}%)</span>
              <span className="text-base font-semibold text-green-600">{currencySign(data.currency)}{marginAmount.toLocaleString()}</span>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg px-3 py-2 bg-white border border-gray-200">
            <span className="text-base font-semibold text-gray-900">Suggested Selling Price</span>
            <span className="text-xl font-semibold text-gray-900">{currencySign(data.currency)}{finalPrice.toLocaleString()}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
