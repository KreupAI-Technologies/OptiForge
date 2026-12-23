'use client';

import { dateText } from '@/lib/date-text';
import React, { useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Target,
  Award,
  AlertCircle,
  CheckCircle,
  Package,
  DollarSign,
  Clock,
  Percent,
} from 'lucide-react';

export interface HistoricalProject {
  id: string;
  name: string;
  completedDate: string;
  estimatedCost: number;
  actualCost: number;
  variance: number;
  variancePercent: number;
  duration: number;
  category: string;
  accuracy: 'excellent' | 'good' | 'fair' | 'poor';
}

export interface BenchmarkMetrics {
  averageAccuracy: number;
  totalProjects: number;
  onBudgetProjects: number;
  overBudgetProjects: number;
  underBudgetProjects: number;
  avgVariancePercent: number;
  bestAccuracy: number;
  worstAccuracy: number;
}

export interface HistoricalBenchmarkingProps {
  currentEstimate: {
    id: string;
    name: string;
    estimatedCost: number;
    category: string;
  };
  similarProjects: HistoricalProject[];
  metrics: BenchmarkMetrics;
  /** ISO currency of the amounts (estimates default to INR). */
  currency?: string;
  className?: string;
}

export const HistoricalBenchmarking: React.FC<HistoricalBenchmarkingProps> = ({
  currentEstimate,
  similarProjects,
  metrics,
  currency = 'INR',
  className = '',
}) => {
  const money = (n: number) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  const getAccuracyConfig = (accuracy: string) => {
    switch (accuracy) {
      case 'excellent':
        return { color: 'text-green-600', bg: 'bg-green-50', label: 'Excellent (±5%)' };
      case 'good':
        return { color: 'text-blue-600', bg: 'bg-blue-50', label: 'Good (±10%)' };
      case 'fair':
        return { color: 'text-yellow-600', bg: 'bg-yellow-50', label: 'Fair (±20%)' };
      case 'poor':
        return { color: 'text-red-600', bg: 'bg-red-50', label: 'Poor (>20%)' };
      default:
        return { color: 'text-gray-600', bg: 'bg-gray-50', label: 'Unknown' };
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Current Estimate */}
      <div className="rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
        <h3 className="text-sm font-semibold mb-2">Current Estimate</h3>
        <p className="text-xl font-semibold mb-1">{currentEstimate.name}</p>
        <p className="text-xl">{money(currentEstimate.estimatedCost)}</p>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-4 gap-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-600 mb-1">Average Accuracy</p>
          <p className="text-xl font-semibold text-blue-600">{Number(metrics.averageAccuracy ?? 0).toFixed(1)}%</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-600 mb-1">On Budget</p>
          <p className="text-xl font-semibold text-green-600">{metrics.onBudgetProjects}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-600 mb-1">Over Budget</p>
          <p className="text-xl font-semibold text-red-600">{metrics.overBudgetProjects}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-600 mb-1">Avg Variance</p>
          <p className="text-xl font-semibold text-orange-600">{Number(metrics.avgVariancePercent ?? 0).toFixed(1)}%</p>
        </div>
      </div>

      {/* Similar Projects */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Similar Historical Projects</h3>
        <div className="space-y-2">
          {similarProjects.map((project) => {
            const accuracyConfig = getAccuracyConfig(project.accuracy);
            return (
              <div key={project.id} className="border-2 border-gray-200 rounded-lg p-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="font-semibold text-gray-900">{project.name}</h4>
                    <p className="text-sm text-gray-600">Completed: {dateText(project.completedDate)}</p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${accuracyConfig.bg} ${accuracyConfig.color}`}>
                    {accuracyConfig.label}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <p className="text-xs text-gray-500">Estimated</p>
                    <p className="text-sm font-semibold">{money(project.estimatedCost)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Actual</p>
                    <p className="text-sm font-semibold">{money(project.actualCost)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Variance</p>
                    <p className={`text-sm font-semibold ${project.variance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {project.variance > 0 ? '+' : ''}{money(project.variance)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Variance %</p>
                    <p className={`text-sm font-semibold ${project.variancePercent > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {project.variancePercent > 0 ? '+' : ''}{Number(project.variancePercent ?? 0).toFixed(1)}%
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
