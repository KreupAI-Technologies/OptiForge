'use client';

import React, { useEffect, useRef } from 'react';
import {
  Thermometer,
  Activity,
  Zap,
  Gauge,
  Waves,
  Battery,
  Droplets,
  Wind,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';

// ============================================================================
// Types
// ============================================================================

export interface SensorReading {
  timestamp: Date;
  value: number;
}

export interface SensorData {
  id: string;
  name: string;
  type: 'temperature' | 'vibration' | 'power' | 'pressure' | 'humidity' | 'airflow' | 'other';
  unit: string;
  currentValue: number;
  readings: SensorReading[];
  minThreshold: number;
  maxThreshold: number;
  /** False when the reading carried no threshold (min/max are then 0). */
  hasThreshold?: boolean;
  trend: 'up' | 'down' | 'stable';
  status: 'normal' | 'warning' | 'critical';
}

export interface IoTSensorChartsProps {
  /** Sensor series from equipment health assessments (monitoring-insights sensorSeries). */
  sensors: SensorData[];
  /** The machine (work centre) the readings belong to; null when none is chosen. */
  machineName?: string | null;
  loading?: boolean;
}

// ============================================================================
// Sensor Configuration
// ============================================================================

const sensorConfig: Record<string, {
  icon: React.ElementType;
  color: string;
  bgColor: string;
  gradientFrom: string;
  gradientTo: string;
}> = {
  temperature: {
    icon: Thermometer,
    color: 'text-red-500',
    bgColor: 'bg-red-100',
    gradientFrom: '#ef4444',
    gradientTo: '#fca5a5',
  },
  vibration: {
    icon: Activity,
    color: 'text-purple-500',
    bgColor: 'bg-purple-100',
    gradientFrom: '#8b5cf6',
    gradientTo: '#c4b5fd',
  },
  power: {
    icon: Zap,
    color: 'text-yellow-500',
    bgColor: 'bg-yellow-100',
    gradientFrom: '#eab308',
    gradientTo: '#fde047',
  },
  pressure: {
    icon: Gauge,
    color: 'text-blue-500',
    bgColor: 'bg-blue-100',
    gradientFrom: '#3b82f6',
    gradientTo: '#93c5fd',
  },
  humidity: {
    icon: Droplets,
    color: 'text-cyan-500',
    bgColor: 'bg-cyan-100',
    gradientFrom: '#06b6d4',
    gradientTo: '#67e8f9',
  },
  airflow: {
    icon: Wind,
    color: 'text-green-500',
    bgColor: 'bg-green-100',
    gradientFrom: '#22c55e',
    gradientTo: '#86efac',
  },
  other: {
    icon: Battery,
    color: 'text-gray-500',
    bgColor: 'bg-gray-100',
    gradientFrom: '#6b7280',
    gradientTo: '#d1d5db',
  },
};

// ============================================================================
// Mini Line Chart Component
// ============================================================================

function MiniLineChart({
  data,
  width = 200,
  height = 60,
  color,
  minThreshold,
  maxThreshold,
}: {
  data: SensorReading[];
  width?: number;
  height?: number;
  color: string;
  minThreshold?: number;
  maxThreshold?: number;
}) {
  if (data.length < 2) return null;

  const values = data.map(d => d.value);
  const min = Math.min(...values, minThreshold || Infinity) * 0.95;
  const max = Math.max(...values, maxThreshold || -Infinity) * 1.05;
  const range = max - min || 1;

  const points = data.map((d, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((d.value - min) / range) * height;
    return `${x},${y}`;
  }).join(' ');

  // Create area path
  const areaPath = `M 0,${height} L ${points} L ${width},${height} Z`;

  // Threshold lines
  const minThresholdY = minThreshold ? height - ((minThreshold - min) / range) * height : null;
  const maxThresholdY = maxThreshold ? height - ((maxThreshold - min) / range) * height : null;

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={`gradient-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Area fill */}
      <path
        d={areaPath}
        fill={`url(#gradient-${color.replace('#', '')})`}
      />

      {/* Threshold lines */}
      {minThresholdY && minThresholdY >= 0 && minThresholdY <= height && (
        <line
          x1="0"
          y1={minThresholdY}
          x2={width}
          y2={minThresholdY}
          stroke="#ef4444"
          strokeWidth="1"
          strokeDasharray="4,4"
          opacity="0.5"
        />
      )}
      {maxThresholdY && maxThresholdY >= 0 && maxThresholdY <= height && (
        <line
          x1="0"
          y1={maxThresholdY}
          x2={width}
          y2={maxThresholdY}
          stroke="#ef4444"
          strokeWidth="1"
          strokeDasharray="4,4"
          opacity="0.5"
        />
      )}

      {/* Line */}
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Current value dot */}
      <circle
        cx={width}
        cy={height - ((values[values.length - 1] - min) / range) * height}
        r="4"
        fill={color}
        className="animate-pulse"
      />
    </svg>
  );
}

// ============================================================================
// Sensor Card Component
// ============================================================================

function SensorCard({ sensor }: { sensor: SensorData }) {
  const config = sensorConfig[sensor.type];
  const Icon = config.icon;

  const getStatusColor = () => {
    switch (sensor.status) {
      case 'critical':
        return 'border-red-500 bg-red-50 dark:bg-red-900/20';
      case 'warning':
        return 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/20';
      default:
        return 'border-gray-200 bg-white dark:bg-gray-800 dark:border-gray-700';
    }
  };

  const getTrendIcon = () => {
    switch (sensor.trend) {
      case 'up':
        return <TrendingUp className="w-4 h-4 text-green-500" />;
      case 'down':
        return <TrendingDown className="w-4 h-4 text-red-500" />;
      default:
        return <Minus className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className={`relative p-3 rounded-xl border-2 transition-all duration-300 ${getStatusColor()}`}>
      {/* Alert indicator */}
      {sensor.status !== 'normal' && (
        <span
          className="absolute top-2 right-2 p-1"
          title={sensor.status === 'critical' ? 'Outside its threshold' : 'Near its threshold'}
        >
          <AlertTriangle className={`w-5 h-5 ${sensor.status === 'critical' ? 'text-red-500 animate-pulse' : 'text-yellow-500'}`} />
        </span>
      )}

      {/* Header */}
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-lg ${config.bgColor} flex items-center justify-center`}>
          <Icon className={`w-5 h-5 ${config.color}`} />
        </div>
        <div>
          <h4 className="font-medium text-gray-900 dark:text-white">{sensor.name}</h4>
          <p className="text-xs text-gray-500 capitalize">{sensor.type}</p>
        </div>
      </div>

      {/* Current Value */}
      <div className="flex items-end justify-between mb-3">
        <div>
          <span className="text-3xl font-bold text-gray-900 dark:text-white">
            {Number(sensor.currentValue ?? 0).toFixed(1)}
          </span>
          <span className="text-sm text-gray-500 ml-1">{sensor.unit}</span>
        </div>
        <div className="flex items-center gap-1">
          {getTrendIcon()}
          <span className="text-xs text-gray-500">
            {sensor.trend === 'up' ? '+' : sensor.trend === 'down' ? '-' : ''}
            {Math.abs((sensor.readings ?? []).length > 1
              ? sensor.currentValue - sensor.readings[(sensor.readings ?? []).length - 2]?.value
              : 0
            ).toFixed(1)}
          </span>
        </div>
      </div>

      {/* Mini Chart */}
      <div className="mb-3">
        <MiniLineChart
          data={sensor.readings}
          width={200}
          height={50}
          color={config.gradientFrom}
          minThreshold={sensor.hasThreshold === false ? undefined : sensor.minThreshold}
          maxThreshold={sensor.hasThreshold === false ? undefined : sensor.maxThreshold}
        />
      </div>

      {/* Threshold Info */}
      <div className="flex justify-between text-xs text-gray-500">
        {sensor.hasThreshold === false ? (
          <span>No threshold recorded</span>
        ) : (
          <>
            <span>Min: {sensor.minThreshold}{sensor.unit}</span>
            <span>Max: {sensor.maxThreshold}{sensor.unit}</span>
          </>
        )}
        <span>{(sensor.readings ?? []).length} reading{(sensor.readings ?? []).length === 1 ? '' : 's'}</span>
      </div>
    </div>
  );
}

// ============================================================================
// Large Chart Component
// ============================================================================

function LargeLineChart({
  sensors,
  height = 200,
}: {
  sensors: SensorData[];
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const chartHeight = height;

    // Clear canvas
    ctx.clearRect(0, 0, width, chartHeight);

    // Draw grid
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = (chartHeight / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Draw each sensor line
    sensors.forEach(sensor => {
      const config = sensorConfig[sensor.type];
      const readings = sensor.readings;
      if (readings.length < 2) return;

      const values = readings.map(r => r.value);
      const min = Math.min(...values) * 0.9;
      const max = Math.max(...values) * 1.1;
      const range = max - min || 1;

      ctx.strokeStyle = config.gradientFrom;
      ctx.lineWidth = 2;
      ctx.beginPath();

      readings.forEach((reading, i) => {
        const x = (i / (readings.length - 1)) * width;
        const y = chartHeight - ((reading.value - min) / range) * chartHeight;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });

      ctx.stroke();
    });
  }, [sensors, height]);

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={height}
      className="w-full"
    />
  );
}

// ============================================================================
// IoT Sensor Charts Component
// ============================================================================

export function IoTSensorCharts({ sensors, machineName = null, loading = false }: IoTSensorChartsProps) {
  const points = sensors.reduce((m, x) => Math.max(m, (x.readings ?? []).length), 0);
  // Count alerts
  const alertCount = sensors.filter(s => s.status !== 'normal').length;

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-gradient-to-r from-teal-600 to-cyan-600 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <Waves className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">IoT Sensor Data</h2>
              <p className="text-sm text-teal-100">{machineName ?? 'No machine selected'} · readings from equipment health assessments</p>
            </div>
          </div>

          {alertCount > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-red-500/20 rounded-full">
              <AlertTriangle className="w-4 h-4 text-red-300" />
              <span className="text-sm font-medium">{alertCount} Alert(s)</span>
            </div>
          )}
        </div>
      </div>

      {/* Sensor Cards Grid */}
      <div className="p-6">
        {sensors.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {loading
              ? 'Loading sensor readings…'
              : machineName
                ? `No sensor readings recorded for ${machineName}. Readings arrive with equipment health assessments.`
                : 'Choose a machine to see its sensor readings.'}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {sensors.map(sensor => (
            <SensorCard key={sensor.id} sensor={sensor} />
          ))}
        </div>

        {/* Combined Chart View */}
        {points > 1 && (
        <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Combined Sensor Trends (last {points} assessments)
          </h3>
          <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-3">
            <LargeLineChart sensors={sensors} height={150} />
            <div className="flex flex-wrap gap-2 mt-4 justify-center">
              {sensors.map(sensor => {
                const config = sensorConfig[sensor.type];
                return (
                  <div key={sensor.id} className="flex items-center gap-2 text-xs">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: config.gradientFrom }}
                    />
                    <span className="text-gray-600 dark:text-gray-400">{sensor.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

export default IoTSensorCharts;
