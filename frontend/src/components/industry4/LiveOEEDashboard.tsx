'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  Gauge,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Zap,
} from 'lucide-react';

// ============================================================================
// Types
// ============================================================================

export interface OEEData {
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  target: number;
  trend: 'up' | 'down' | 'stable';
  lastUpdated: Date;
}

export interface OEEGaugeProps {
  data: OEEData;
  label: string;
  variant?: 'availability' | 'performance' | 'quality' | 'oee';
  size?: 'sm' | 'md' | 'lg';
  showTrend?: boolean;
  animated?: boolean;
}

// ============================================================================
// Gauge Component
// ============================================================================

function CircularGauge({
  value,
  target,
  label,
  color,
  size = 'md',
  trend,
  showTrend = true,
  animated = true,
}: {
  value: number;
  target: number;
  label: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  trend?: 'up' | 'down' | 'stable';
  showTrend?: boolean;
  animated?: boolean;
}) {
  const [displayValue, setDisplayValue] = useState(0);
  const prevValueRef = useRef(0);

  // Animate value changes
  useEffect(() => {
    if (!animated) {
      setDisplayValue(value);
      return;
    }

    const startValue = prevValueRef.current;
    const endValue = value;
    const duration = 1000;
    const startTime = performance.now();

    const animateValue = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Easing function
      const easeOutQuart = 1 - Math.pow(1 - progress, 4);
      const currentValue = startValue + (endValue - startValue) * easeOutQuart;

      setDisplayValue(currentValue);

      if (progress < 1) {
        requestAnimationFrame(animateValue);
      }
    };

    requestAnimationFrame(animateValue);
    prevValueRef.current = value;
  }, [value, animated]);

  const sizes = {
    sm: { width: 120, stroke: 8, fontSize: 'text-lg' },
    md: { width: 160, stroke: 10, fontSize: 'text-2xl' },
    lg: { width: 200, stroke: 12, fontSize: 'text-3xl' },
  };

  const { width, stroke, fontSize } = sizes[size];
  const radius = (width - stroke) / 2;
  const circumference = radius * 2 * Math.PI;
  const progress = (displayValue / 100) * circumference;
  const targetProgress = (target / 100) * circumference;

  const getStatusColor = (val: number, tgt: number) => {
    if (val >= tgt) return 'text-green-500';
    if (val >= tgt * 0.9) return 'text-yellow-500';
    return 'text-red-500';
  };

  const getTrendIcon = () => {
    if (!showTrend || !trend) return null;
    switch (trend) {
      case 'up':
        return <TrendingUp className="w-4 h-4 text-green-500" />;
      case 'down':
        return <TrendingDown className="w-4 h-4 text-red-500" />;
      default:
        return <Minus className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width, height: width }}>
        <svg className="-rotate-90" width={width} height={width}>
          {/* Background circle */}
          <circle
            cx={width / 2}
            cy={width / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            className="text-gray-200 dark:text-gray-700"
          />

          {/* Target indicator */}
          <circle
            cx={width / 2}
            cy={width / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={circumference - targetProgress}
            className="text-gray-300 dark:text-gray-600"
            strokeLinecap="round"
          />

          {/* Progress circle */}
          <circle
            cx={width / 2}
            cy={width / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={circumference - progress}
            strokeLinecap="round"
            style={{
              filter: displayValue >= target ? 'drop-shadow(0 0 6px currentColor)' : 'none',
            }}
          />
        </svg>

        {/* Center content */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`${fontSize} font-semibold ${getStatusColor(displayValue, target)}`}>
            {displayValue.toFixed(1)}%
          </span>
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <span>Target: {target}%</span>
            {getTrendIcon()}
          </div>
        </div>
      </div>

      <span className="mt-2 text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </span>
    </div>
  );
}

// ============================================================================
// Live OEE Dashboard Component
// ============================================================================

export interface LiveOEEDashboardProps {
  /** OEE of the latest recorded day (see monitoring-insights oeeView); null when nothing is recorded. */
  data: (OEEData & {
    day: string;
    records: number;
    plannedMinutes: number;
    operatingMinutes: number;
    goodCount: number;
    totalCount: number;
    avgCycleTime: number | null;
  }) | null;
  /** Name of the selected line, or "All lines". */
  lineName?: string;
  loading?: boolean;
  showDetails?: boolean;
}

export function LiveOEEDashboard({
  data,
  lineName = 'All lines',
  loading = false,
  showDetails = true,
}: LiveOEEDashboardProps) {
  if (!data) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-sm text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white mb-1">
          <Gauge className="w-4 h-4" /> OEE Monitor
        </div>
        {loading ? 'Loading OEE records…' : `No OEE records for ${lineName}. OEE appears here once shifts are recorded under Production > OEE.`}
      </div>
    );
  }
  const oeeData = data;

  const getOEEStatus = () => {
    if (oeeData.oee >= oeeData.target) {
      return { label: 'On Target', color: 'bg-green-100 text-green-800', icon: CheckCircle };
    }
    if (oeeData.oee >= oeeData.target * 0.9) {
      return { label: 'Near Target', color: 'bg-yellow-100 text-yellow-800', icon: AlertTriangle };
    }
    return { label: 'Below Target', color: 'bg-red-100 text-red-800', icon: AlertTriangle };
  };

  const status = getOEEStatus();
  const StatusIcon = status.icon;
  const hours = (m: number) => (m / 60).toFixed(1);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-white border-b border-gray-200 text-gray-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">OEE Monitor</h2>
              <p className="text-sm text-gray-600">
                {lineName} · {oeeData.day} · {oeeData.records} record{oeeData.records === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <span className={`px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-1 ${status.color}`}>
            <StatusIcon className="w-3 h-3" />
            {status.label} ({oeeData.target}%)
          </span>
        </div>
      </div>

      {/* Gauges */}
      <div className="p-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <CircularGauge
            value={oeeData.availability}
            target={95}
            label="Availability"
            color="var(--chart-4)"
            size="md"
            trend={oeeData.trend}
          />
          <CircularGauge
            value={oeeData.performance}
            target={90}
            label="Performance"
            color="var(--chart-1)"
            size="md"
            trend={oeeData.trend}
          />
          <CircularGauge
            value={oeeData.quality}
            target={99}
            label="Quality"
            color="var(--chart-3)"
            size="md"
            trend={oeeData.trend}
          />
          <CircularGauge
            value={oeeData.oee}
            target={oeeData.target}
            label="OEE"
            color={oeeData.oee >= oeeData.target ? 'var(--chart-4)' : 'var(--chart-6)'}
            size="md"
            trend={oeeData.trend}
          />
        </div>

        {/* Details Section */}
        {showDetails && (
          <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                  <Activity className="w-4 h-4" />
                  <span className="text-xs font-medium">Run time</span>
                </div>
                <p className="text-base font-semibold text-gray-900 dark:text-white">
                  {hours(oeeData.operatingMinutes)}h / {hours(oeeData.plannedMinutes)}h
                </p>
              </div>

              <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                  <Zap className="w-4 h-4" />
                  <span className="text-xs font-medium">Cycle Time</span>
                </div>
                <p className="text-base font-semibold text-gray-900 dark:text-white">
                  {oeeData.avgCycleTime == null ? '—' : `${Number(oeeData.avgCycleTime ?? 0).toFixed(1)}s`}
                </p>
              </div>

              <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-xs font-medium">Good Parts</span>
                </div>
                <p className="text-base font-semibold text-gray-900 dark:text-white">
                  {(oeeData.goodCount ?? 0).toLocaleString()} / {(oeeData.totalCount ?? 0).toLocaleString()}
                </p>
              </div>

              <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                  <RefreshCw className="w-4 h-4" />
                  <span className="text-xs font-medium">Last recorded</span>
                </div>
                <p className="text-base font-semibold text-gray-900 dark:text-white">
                  {(oeeData.lastUpdated ?? 0).toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default LiveOEEDashboard;
