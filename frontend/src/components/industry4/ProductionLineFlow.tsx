'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Package,
  Truck,
  Factory,
  Cog,
  ClipboardCheck,
} from 'lucide-react';

// ============================================================================
// Types
// ============================================================================

export type StationStatus = 'active' | 'idle' | 'error' | 'maintenance';

export interface Station {
  id: string;
  name: string;
  type: 'input' | 'process' | 'quality' | 'output';
  status: StationStatus;
  processTime: number; // seconds
  currentItem?: string;
  itemsProcessed: number;
  efficiency: number;
}

export interface WorkItem {
  id: string;
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  currentStation: number;
  progress: number; // 0-100
  color: string;
}

export interface ProductionLineFlowProps {
  /** The line's stations and open work orders (monitoring-insights lineFlow). */
  flow: {
    line: { id: string; name: string } | null;
    stations: Station[];
    items: WorkItem[];
    produced: number;
    rejected: number;
    planned: number;
  };
  loading?: boolean;
  onStationClick?: (station: Station) => void;
}

// ============================================================================
// Station Configuration
// ============================================================================

const stationTypeConfig: Record<string, {
  icon: React.ElementType;
  color: string;
  bgColor: string;
}> = {
  input: {
    icon: Package,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
  },
  process: {
    icon: Cog,
    color: 'text-indigo-600',
    bgColor: 'bg-indigo-100',
  },
  quality: {
    icon: ClipboardCheck,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
  },
  output: {
    icon: Truck,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
  },
};

const statusConfig: Record<StationStatus, {
  color: string;
  borderColor: string;
  label: string;
}> = {
  active: {
    color: 'bg-green-500',
    borderColor: 'border-green-500',
    label: 'Active',
  },
  idle: {
    color: 'bg-yellow-500',
    borderColor: 'border-yellow-500',
    label: 'Idle',
  },
  error: {
    color: 'bg-red-500',
    borderColor: 'border-red-500',
    label: 'Error',
  },
  maintenance: {
    color: 'bg-blue-500',
    borderColor: 'border-blue-500',
    label: 'Maintenance',
  },
};

// ============================================================================
// Animated Work Item Component
// ============================================================================

function AnimatedWorkItem({
  item,
  stationCount,
  containerWidth,
}: {
  item: WorkItem;
  stationCount: number;
  containerWidth: number;
}) {
  const stationWidth = containerWidth / stationCount;
  const basePosition = item.currentStation * stationWidth;
  const progressOffset = (item.progress / 100) * stationWidth;
  const position = basePosition + progressOffset - 20; // Center the item

  return (
    <div
      className="absolute top-1/2 transform -translate-y-1/2 transition-all duration-300 ease-linear"
      style={{ left: `${position}px` }}
    >
      <div
        className={`w-10 h-10 rounded-lg shadow-lg flex items-center justify-center ${
          item.status === 'rejected' ? 'bg-red-500' :
          item.status === 'completed' ? 'bg-green-500' : item.color
        }`}
      >
        <Box className="w-5 h-5 text-white" />
      </div>
      <div className="absolute -bottom-5 left-1/2 transform -translate-x-1/2 whitespace-nowrap">
        <span className="text-[10px] text-gray-600 dark:text-gray-400 font-medium">
          {item.name}
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// Station Component
// ============================================================================

function StationNode({
  station,
  isFirst,
  isLast,
  onClick,
}: {
  station: Station;
  isFirst: boolean;
  isLast: boolean;
  onClick?: () => void;
}) {
  const typeConfig = stationTypeConfig[station.type];
  const status = statusConfig[station.status];
  const Icon = typeConfig.icon;

  return (
    <div className="flex-1 flex flex-col items-center">
      {/* Station Node */}
      <button
        onClick={onClick}
        className={`
          relative w-24 h-24 rounded-xl border-2 ${status.borderColor}
          ${typeConfig.bgColor} transition-all duration-300
          hover:shadow-lg hover:scale-105 cursor-pointer
        `}
      >
        {/* Status indicator */}
        <div className="absolute -top-1 -right-1">
          <span className={`flex h-4 w-4 items-center justify-center`}>
            {station.status === 'active' && (
              <span className={`animate-ping absolute h-full w-full rounded-full ${status.color} opacity-75`} />
            )}
            <span className={`relative rounded-full h-3 w-3 ${status.color}`} />
          </span>
        </div>

        {/* Icon */}
        <div className="flex flex-col items-center justify-center h-full">
          <Icon className={`w-8 h-8 ${typeConfig.color}`} />
          {station.status === 'active' && station.currentItem && (
            <div className="absolute -bottom-0 left-1/2 transform -translate-x-1/2">
              <Cog className="w-4 h-4 text-gray-400 animate-spin" />
            </div>
          )}
        </div>

      </button>

      {/* Station Label */}
      <div className="mt-3 text-center">
        <p className="text-sm font-medium text-gray-900 dark:text-white">{station.name}</p>
        <p className={`text-xs ${(status.color ?? '').replace('bg-', 'text-')}`}>
          {status.label}
        </p>
      </div>

      {/* Stats */}
      <div className="mt-2 text-center">
        <p className="text-xs text-gray-500">
          {station.itemsProcessed} items | {station.efficiency}%
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// Connector Arrow Component
// ============================================================================

function ConnectorArrow({ isActive }: { isActive: boolean }) {
  return (
    <div className="flex items-center justify-center w-16">
      <div className={`relative w-full h-1 ${isActive ? 'bg-green-400' : 'bg-gray-300'} rounded`}>
        {/* Animated flow particles */}
        {isActive && (
          <>
            <div className="absolute top-1/2 transform -translate-y-1/2 w-2 h-2 bg-green-500 rounded-full animate-flow-1" />
            <div className="absolute top-1/2 transform -translate-y-1/2 w-2 h-2 bg-green-500 rounded-full animate-flow-2" />
          </>
        )}
        <ArrowRight className={`absolute -right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 ${isActive ? 'text-green-500' : 'text-gray-400'}`} />
      </div>
    </div>
  );
}

// ============================================================================
// Production Line Flow Component
// ============================================================================

export function ProductionLineFlow({ flow, loading = false, onStationClick }: ProductionLineFlowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(800);
  const { stations, items: workItems } = flow;

  // Handle container resize
  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-gradient-to-r from-orange-600 to-red-600 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <Factory className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Production Line Flow</h2>
              <p className="text-sm text-orange-100">{flow.line?.name ?? 'No line selected'} · open work orders by station</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm">
            <div className="flex items-center gap-1.5" title="Produced on open work orders">
              <CheckCircle className="w-4 h-4 text-green-300" />
              <span>{(flow.produced ?? 0).toLocaleString()} / {(flow.planned ?? 0).toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-1.5" title="Rejected on open work orders">
              <XCircle className="w-4 h-4 text-red-300" />
              <span>{(flow.rejected ?? 0).toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      {stations.length === 0 && (
        <div className="p-6 text-sm text-gray-500 dark:text-gray-400">
          {loading
            ? 'Loading production lines…'
            : flow.line
              ? `${flow.line.name} has no work centres assigned. Add them under Production > Settings > Lines.`
              : 'Choose a production line to see its stations.'}
        </div>
      )}

      {stations.length > 0 && (
      <>
      {/* Production Line Visualization */}
      <div className="p-6">
        {/* Stations */}
        <div
          ref={containerRef}
          className="relative flex items-center justify-between mb-8"
        >
          {stations.map((station, index) => (
            <React.Fragment key={station.id}>
              <StationNode
                station={station}
                isFirst={index === 0}
                isLast={index === stations.length - 1}
                onClick={() => onStationClick?.(station)}
              />
              {index < stations.length - 1 && (
                <ConnectorArrow isActive={station.status === 'active'} />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Work Items Flow Track */}
        <div className="relative h-16 bg-gray-100 dark:bg-gray-700 rounded-lg overflow-hidden">
          {/* Track */}
          <div className="absolute inset-0 flex items-center">
            <div className="w-full h-2 bg-gray-200 dark:bg-gray-600 mx-4 rounded-full">
              {/* Flow animation */}
              <div className="h-full w-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-transparent via-blue-400/30 to-transparent animate-flow-track" />
              </div>
            </div>
          </div>

          {/* Work Items */}
          {workItems.map(item => (
            <AnimatedWorkItem
              key={item.id}
              item={item}
              stationCount={stations.length}
              containerWidth={containerWidth}
            />
          ))}
        </div>

        {/* Legend */}
        <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
          <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
            {(Object.keys(statusConfig) as StationStatus[]).map(status => (
              <div key={status} className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${statusConfig[status].color}`} />
                <span className="text-gray-600 dark:text-gray-400">{statusConfig[status].label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      </>
      )}

      {/* Custom Animation Styles */}
      <style jsx>{`
        @keyframes flow-1 {
          0% { left: 0; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { left: 100%; opacity: 0; }
        }
        @keyframes flow-2 {
          0% { left: 0; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { left: 100%; opacity: 0; }
        }
        @keyframes flow-track {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        .animate-flow-1 {
          animation: flow-1 1.5s linear infinite;
        }
        .animate-flow-2 {
          animation: flow-2 1.5s linear infinite 0.75s;
        }
        .animate-flow-track {
          animation: flow-track 2s linear infinite;
        }
      `}</style>
    </div>
  );
}

export default ProductionLineFlow;
