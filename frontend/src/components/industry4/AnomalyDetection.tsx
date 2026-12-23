'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Activity,
  TrendingUp,
  Zap,
  Thermometer,
  Gauge,
  Clock,
  Eye,
  EyeOff,
  Bell,
  BellOff,
  CheckCircle,
  XCircle,
  RefreshCw,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Minus,
  Info,
  Shield,
} from 'lucide-react';
import { lookup } from '@/lib/lookup';

// ============================================================================
// Types
// ============================================================================

export type AnomalyType = 'spike' | 'drop' | 'drift' | 'pattern' | 'threshold';
export type AnomalySeverity = 'critical' | 'warning' | 'info';
export type MetricType = 'temperature' | 'vibration' | 'power' | 'pressure' | 'quality' | 'throughput';

export interface Anomaly {
  id: string;
  metricType: MetricType;
  anomalyType: AnomalyType;
  severity: AnomalySeverity;
  source: string;
  value: number;
  expectedValue: number;
  deviation: number;
  deviationPercent: number;
  unit: string;
  timestamp: Date;
  description: string;
  acknowledged: boolean;
  autoResolved: boolean;
  historicalData: { time: string; value: number; expected: number }[];
}

export interface AnomalyDetectionProps {
  onAnomalyClick?: (anomaly: Anomaly) => void;
  onAcknowledge?: (anomalyId: string) => void;
  /** Anomalies from /production/anomaly-records (industry4-mappers toAnomalies). */
  data: Anomaly[];
}

// ============================================================================
// Configuration
// ============================================================================

const metricConfig: Record<MetricType, {
  icon: React.ElementType;
  color: string;
  bgColor: string;
  label: string;
}> = {
  temperature: {
    icon: Thermometer,
    color: 'text-red-600',
    bgColor: 'bg-red-100',
    label: 'Temperature',
  },
  vibration: {
    icon: Activity,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    label: 'Vibration',
  },
  power: {
    icon: Zap,
    color: 'text-yellow-600',
    bgColor: 'bg-yellow-100',
    label: 'Power',
  },
  pressure: {
    icon: Gauge,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    label: 'Pressure',
  },
  quality: {
    icon: Shield,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    label: 'Quality',
  },
  throughput: {
    icon: TrendingUp,
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-100',
    label: 'Throughput',
  },
};

const severityConfig: Record<AnomalySeverity, {
  color: string;
  bgColor: string;
  borderColor: string;
  label: string;
  icon: React.ElementType;
}> = {
  critical: {
    color: 'text-red-600',
    bgColor: 'bg-red-50',
    borderColor: 'border-red-500',
    label: 'Critical',
    icon: XCircle,
  },
  warning: {
    color: 'text-yellow-600',
    bgColor: 'bg-yellow-50',
    borderColor: 'border-yellow-500',
    label: 'Warning',
    icon: AlertTriangle,
  },
  info: {
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-500',
    label: 'Info',
    icon: Info,
  },
};

const anomalyTypeLabels: Record<AnomalyType, string> = {
  spike: 'Sudden Spike',
  drop: 'Sudden Drop',
  drift: 'Gradual Drift',
  pattern: 'Pattern Anomaly',
  threshold: 'Threshold Breach',
};

// ============================================================================
// Mini Sparkline Component
// ============================================================================

function Sparkline({
  data,
  width = 120,
  height = 40,
  showAnomaly = true,
}: {
  data: { time: string; value: number; expected: number }[];
  width?: number;
  height?: number;
  showAnomaly?: boolean;
}) {
  if (data.length < 2) return null;

  const values = data.map(d => d.value);
  const expected = data.map(d => d.expected);
  const allValues = [...values, ...expected];
  const min = Math.min(...allValues) * 0.95;
  const max = Math.max(...allValues) * 1.05;
  const range = max - min || 1;

  const getY = (val: number) => height - ((val - min) / range) * height;

  const valuePath = data.map((d, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = getY(d.value);
    return `${i === 0 ? 'M' : 'L'} ${x},${y}`;
  }).join(' ');

  const expectedPath = data.map((d, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = getY(d.expected);
    return `${i === 0 ? 'M' : 'L'} ${x},${y}`;
  }).join(' ');

  // Find anomaly point (last point with significant deviation)
  const lastPoint = data[data.length - 1];
  const anomalyX = width;
  const anomalyY = getY(lastPoint.value);

  return (
    <svg width={width} height={height} className="overflow-visible">
      {/* Expected range band */}
      <path
        d={expectedPath}
        fill="none"
        stroke="var(--chart-5)"
        strokeWidth="1"
        strokeDasharray="4,4"
        opacity="0.5"
      />

      {/* Value line */}
      <path
        d={valuePath}
        fill="none"
        stroke="var(--chart-3)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Anomaly indicator */}
      {showAnomaly && (
        <>
          <circle
            cx={anomalyX}
            cy={anomalyY}
            r="6"
            fill="var(--chart-6)"
            className="animate-pulse"
          />
          <circle
            cx={anomalyX}
            cy={anomalyY}
            r="3"
            fill="#fff"
          />
        </>
      )}
    </svg>
  );
}

// ============================================================================
// Anomaly Card Component
// ============================================================================

function AnomalyCard({
  anomaly,
  onAcknowledge,
  onClick,
}: {
  anomaly: Anomaly;
  onAcknowledge?: () => void;
  onClick?: () => void;
}) {
  const metric = lookup(metricConfig, anomaly.metricType);
  const severity = lookup(severityConfig, anomaly.severity);
  const MetricIcon = metric.icon;
  const SeverityIcon = severity.icon;

  const DeviationIcon = anomaly.deviation > 0 ? ArrowUp : anomaly.deviation < 0 ? ArrowDown : Minus;
  const deviationColor = anomaly.deviation > 0 ? 'text-red-500' : 'text-blue-500';

  const timeSince = () => {
    const seconds = Math.floor((Date.now() - anomaly.timestamp.getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    return `${Math.floor(seconds / 3600)}h ago`;
  };

  return (
    <div
      className={`relative p-3 rounded-lg border-2 ${severity.borderColor} ${severity.bgColor}  ${anomaly.acknowledged ? 'opacity-60' : ''}
        ${anomaly.autoResolved ? 'border-green-500 bg-green-50' : ''}
      `}
    >
      {/* Pulse indicator for critical */}
      {anomaly.severity === 'critical' && !anomaly.acknowledged && (
        <div className="absolute top-2 right-2">
          <span className="flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
        </div>
      )}

      <div className="flex items-start gap-3">
        {/* Metric Icon */}
        <div className="flex-shrink-0 text-gray-400">
          <MetricIcon className="h-4 w-4" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${severity.bgColor} ${severity.color} border ${severity.borderColor}`}>
              <SeverityIcon className="w-3 h-3 inline mr-1" />
              {severity.label}
            </span>
            <span className="text-xs text-gray-500">{anomalyTypeLabels[anomaly.anomalyType]}</span>
          </div>

          <h3 className="font-semibold text-gray-900 dark:text-white">{metric.label} Anomaly</h3>
          <p className="text-sm text-gray-500">{anomaly.source}</p>

          {/* Values */}
          <div className="mt-2 flex items-center gap-2">
            <div>
              <p className="text-xs text-gray-500">Current</p>
              <p className="text-base font-semibold text-gray-900">{Number(anomaly.value ?? 0).toFixed(1)}{anomaly.unit}</p>
            </div>
            <div className={`flex items-center gap-1 ${deviationColor}`}>
              <DeviationIcon className="w-4 h-4" />
              <span className="text-sm font-medium">
                {anomaly.deviation > 0 ? '+' : ''}{Number(anomaly.deviationPercent ?? 0).toFixed(1)}%
              </span>
            </div>
            <div>
              <p className="text-xs text-gray-500">Expected</p>
              <p className="text-sm font-medium text-gray-600">{Number(anomaly.expectedValue ?? 0).toFixed(1)}{anomaly.unit}</p>
            </div>
          </div>

          {/* Description */}
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{anomaly.description}</p>
        </div>

        {/* Sparkline */}
        <div className="flex-shrink-0">
          <Sparkline
            data={anomaly.historicalData}
            width={100}
            height={40}
            showAnomaly={!anomaly.autoResolved}
          />
        </div>
      </div>

      {/* Footer */}
      <div className="mt-3 pt-3 border-t border-gray-200/50 flex items-center justify-between">
        <span className="text-xs text-gray-500 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" />
          {timeSince()}
        </span>

        <div className="flex items-center gap-2">
          {anomaly.autoResolved ? (
            <span className="text-xs text-green-600 flex items-center gap-1">
              <CheckCircle className="w-4 h-4" />
              Auto-resolved
            </span>
          ) : !anomaly.acknowledged ? (
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onAcknowledge?.();
              }}
            >
              Acknowledge
            </Button>
          ) : (
            <span className="text-xs text-gray-500 flex items-center gap-1">
              <Eye className="w-4 h-4" />
              Acknowledged
            </span>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={onClick}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Summary Stats Component
// ============================================================================

function SummaryStats({ anomalies }: { anomalies: Anomaly[] }) {
  const critical = anomalies.filter(a => a.severity === 'critical' && !a.acknowledged).length;
  const warning = anomalies.filter(a => a.severity === 'warning' && !a.acknowledged).length;
  const autoResolved = anomalies.filter(a => a.autoResolved).length;
  const total = anomalies.length;

  return (
    <div className="grid grid-cols-4 gap-2 mb-2">
      <div className="text-center p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
        <p className="text-xl font-semibold text-gray-900 dark:text-white">{total}</p>
        <p className="text-xs text-gray-500">Total Detected</p>
      </div>
      <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{critical}</p>
        <p className="text-xs text-gray-600">Critical</p>
      </div>
      <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{warning}</p>
        <p className="text-xs text-gray-600">Warnings</p>
      </div>
      <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
        <p className="text-xl font-semibold text-gray-900">{autoResolved}</p>
        <p className="text-xs text-gray-600">Auto-Resolved</p>
      </div>
    </div>
  );
}

// ============================================================================
// Anomaly Detection Component
// ============================================================================

export function AnomalyDetection({
  onAnomalyClick,
  onAcknowledge,
  data,
}: AnomalyDetectionProps) {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [filter, setFilter] = useState<AnomalySeverity | 'all'>('all');
  const [showAcknowledged, setShowAcknowledged] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setAnomalies(data);
    setIsLoading(false);
  }, [data]);

  // Handle acknowledge
  const handleAcknowledge = (anomalyId: string) => {
    setAnomalies(prev => prev.map(a =>
      a.id === anomalyId ? { ...a, acknowledged: true } : a
    ));
    onAcknowledge?.(anomalyId);
  };

  // Filter anomalies
  const filteredAnomalies = anomalies.filter(a => {
    const matchesSeverity = filter === 'all' || a.severity === filter;
    const matchesAcknowledged = showAcknowledged || !a.acknowledged;
    return matchesSeverity && matchesAcknowledged;
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-white border-b border-gray-200 text-gray-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Anomaly Detection</h2>
              <p className="text-sm text-gray-600">Real-time metric deviation alerts</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Mute alerts' : 'Enable sounds'}
            >
              {soundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setShowAcknowledged(!showAcknowledged)}
              title={showAcknowledged ? 'Hide acknowledged' : 'Show all'}
            >
              {showAcknowledged ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-3">
        {/* Summary Stats */}
        <SummaryStats anomalies={anomalies} />

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-1.5 py-0.5 rounded text-xs font-medium transition-colors ${
              filter === 'all'
                ? 'bg-gray-800 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            All
          </button>
          {(Object.keys(severityConfig) as AnomalySeverity[]).map(severity => {
            const config = severityConfig[severity];
            return (
              <button
                key={severity}
                onClick={() => setFilter(severity)}
                className={`px-1.5 py-0.5 rounded text-xs font-medium transition-colors ${
                  filter === severity
                    ? `${config.bgColor} ${config.color} border ${config.borderColor}`
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {config.label}
              </button>
            );
          })}
        </div>

        {/* Anomaly List */}
        <div className="space-y-2 max-h-[500px] overflow-y-auto">
          {filteredAnomalies.map(anomaly => (
            <AnomalyCard
              key={anomaly.id}
              anomaly={anomaly}
              onAcknowledge={() => handleAcknowledge(anomaly.id)}
              onClick={() => onAnomalyClick?.(anomaly)}
            />
          ))}

          {filteredAnomalies.length === 0 && (
            <div className="text-center py-6 text-gray-500">
              <CheckCircle className="w-5 h-5 mb-3 text-green-400" />
              <p className="font-medium">No anomalies</p>
              <p className="text-sm">No anomalies detected</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AnomalyDetection;
