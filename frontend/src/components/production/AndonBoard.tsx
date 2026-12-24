'use client';

import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Factory,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pause,
  XCircle,
  TrendingUp,
  TrendingDown,
  Activity,
  Zap,
  Users,
  Package,
  Timer,
  Volume2,
  VolumeX,
  Maximize2,
  RefreshCw,
} from 'lucide-react';

export interface ProductionLine {
  id: string;
  name: string;
  status: 'running' | 'stopped' | 'changeover' | 'breakdown' | 'idle';
  currentProduct?: string;
  workOrderNumber?: string;
  target: number;
  actual: number;
  oee: number;
  cycleTime: number; // seconds
  operator?: string;
  shift?: string;
  alerts?: Alert[];
  lastUpdate: Date;
}

export interface Alert {
  id: string;
  type: 'quality' | 'safety' | 'maintenance' | 'material' | 'general';
  severity: 'critical' | 'warning' | 'info';
  message: string;
  timestamp: Date;
  acknowledged?: boolean;
}

export interface AndonMetrics {
  totalOEE: number;
  totalOutput: number;
  totalTarget: number;
  activeLines: number;
  totalLines: number;
  /** Shown only when the caller has them. */
  qualityRate?: number;
  availability?: number;
  performance?: number;
}

interface AndonBoardProps {
  lines: ProductionLine[];
  metrics?: AndonMetrics;
  onAlertAcknowledge?: (alertId: string, lineId: string) => void;
  onLineClick?: (line: ProductionLine) => void;
  refreshInterval?: number; // ms
  onRefresh?: () => void;
  showClock?: boolean;
  companyName?: string;
  plantName?: string;
  className?: string;
}

/**
 * AndonBoard - Large display view for production status
 * Designed for big screens on the shop floor
 */
export function AndonBoard({
  lines,
  metrics,
  onAlertAcknowledge,
  onLineClick,
  refreshInterval = 30000,
  onRefresh,
  showClock = true,
  companyName = 'OptiForge',
  plantName = 'Plant 1',
  className = ''
}: AndonBoardProps) {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [blinkingAlerts, setBlinkingAlerts] = useState(true);

  // Update clock
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto refresh
  useEffect(() => {
    if (refreshInterval && onRefresh) {
      const timer = setInterval(() => {
        onRefresh();
        setLastRefresh(new Date());
      }, refreshInterval);
      return () => clearInterval(timer);
    }
  }, [refreshInterval, onRefresh]);

  // Blinking animation for alerts
  useEffect(() => {
    const timer = setInterval(() => {
      setBlinkingAlerts(prev => !prev);
    }, 500);
    return () => clearInterval(timer);
  }, []);

  // Calculate metrics if not provided
  const calculatedMetrics = useMemo<AndonMetrics>(() => {
    if (metrics) return metrics;

    const totalTarget = lines.reduce((sum, l) => sum + (Number(l.target) || 0), 0);
    const totalOutput = lines.reduce((sum, l) => sum + (Number(l.actual) || 0), 0);
    const avgOEE = lines.length > 0 ? lines.reduce((sum, l) => sum + (Number(l.oee) || 0), 0) / (lines.length || 1) : 0;
    const activeLines = lines.filter(l => l.status === 'running').length;

    return {
      totalOEE: avgOEE,
      totalOutput,
      totalTarget,
      activeLines,
      totalLines: lines.length
    };
  }, [metrics, lines]);

  // Get status color
  const getStatusColor = (status: ProductionLine['status']) => {
    const colors = {
      running: 'bg-green-500',
      stopped: 'bg-red-500',
      changeover: 'bg-yellow-500',
      breakdown: 'bg-red-600',
      idle: 'bg-gray-400'
    };
    return colors[status];
  };

  const getStatusBgGradient = (status: ProductionLine['status']) => {
    const gradients = {
      running: 'bg-green-600',
      stopped: 'bg-red-600',
      changeover: 'bg-amber-600',
      breakdown: 'bg-red-600',
      idle: 'bg-gray-200'
    };
    return gradients[status];
  };

  const getStatusIcon = (status: ProductionLine['status']) => {
    const icons = {
      running: CheckCircle2,
      stopped: XCircle,
      changeover: RefreshCw,
      breakdown: AlertTriangle,
      idle: Pause
    };
    return icons[status];
  };

  // Alert counts
  const criticalAlerts = lines.flatMap(l => l.alerts || []).filter(a => a.severity === 'critical' && !a.acknowledged);
  const warningAlerts = lines.flatMap(l => l.alerts || []).filter(a => a.severity === 'warning' && !a.acknowledged);

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  // Format time
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-GB', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  };

  return (
    <div className={`min-h-screen text-gray-900 ${className}`}>
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-3 py-2">
        <div className="flex items-center justify-between">
          {/* Company Info */}
          <div className="flex items-center gap-2">
            <div>
              <h1 className="text-xl font-semibold">{companyName}</h1>
              <p className="text-gray-600">{plantName} - Production Andon</p>
            </div>
          </div>

          {/* Alerts Summary */}
          <div className="flex items-center gap-2">
            {criticalAlerts.length > 0 && (
              <div className={`flex items-center gap-2 px-3 py-2 rounded-lg ${
                blinkingAlerts ? 'bg-red-600' : 'bg-red-700'
              } transition-colors`}>
                <AlertTriangle className="w-4 h-4" />
                <span className="font-semibold">{criticalAlerts.length} Critical</span>
              </div>
            )}
            {warningAlerts.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white">
                <AlertTriangle className="w-4 h-4" />
                <span className="font-semibold">{warningAlerts.length} Warnings</span>
              </div>
            )}
          </div>

          {/* Clock & Controls */}
          <div className="flex items-center gap-3">
            {showClock && (
              <div className="text-right">
                <div suppressHydrationWarning className="text-xl font-mono font-semibold">{formatTime(currentTime)}</div>
                <div suppressHydrationWarning className="text-sm text-gray-600">{formatDate(currentTime)}</div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                onClick={() => setSoundEnabled(!soundEnabled)}
                title={soundEnabled ? 'Mute alerts' : 'Enable sound'}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleFullscreen}
                title="Toggle fullscreen"
              >
                <Maximize2 />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => { onRefresh?.(); setLastRefresh(new Date()); }}
                title="Refresh"
              >
                <RefreshCw />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="p-3">
        {/* Top Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 mb-2">
          {/* OEE */}
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Overall OEE</span>
              <Activity className="w-4 h-4 text-gray-500" />
            </div>
            <div className="text-xl font-semibold">{Number(calculatedMetrics.totalOEE ?? 0).toFixed(1)}%</div>
            <div className="flex items-center gap-1 mt-1 text-sm text-gray-600">
              {calculatedMetrics.totalOEE >= 85 ? (
                <><TrendingUp className="w-4 h-4" /> On Target</>
              ) : (
                <><TrendingDown className="w-4 h-4" /> Below Target</>
              )}
            </div>
          </div>

          {/* Output */}
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Output</span>
              <Package className="w-4 h-4 text-gray-500" />
            </div>
            <div className="text-xl font-semibold">{(calculatedMetrics.totalOutput ?? 0).toLocaleString()}</div>
            <div className="text-sm text-gray-600 mt-1">
              Target: {(calculatedMetrics.totalTarget ?? 0).toLocaleString()}
            </div>
          </div>

          {/* Active Lines */}
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Active Lines</span>
              <Factory className="w-4 h-4 text-gray-500" />
            </div>
            <div className="text-xl font-semibold">{calculatedMetrics.activeLines}/{calculatedMetrics.totalLines}</div>
            <div className="text-sm text-gray-600 mt-1">
              {percentText(calculatedMetrics.activeLines, calculatedMetrics.totalLines, 0)}% Running
            </div>
          </div>

          {/* Availability */}
          {calculatedMetrics.availability !== undefined && (
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Availability</span>
              <Clock className="w-4 h-4 text-gray-500" />
            </div>
            <div className="text-xl font-semibold">{Number(calculatedMetrics.availability ?? 0).toFixed(1)}%</div>
            <div className="h-2 bg-cyan-50 rounded-full mt-2">
              <div
                className="h-full bg-cyan-300 rounded-full"
                style={{ width: `${calculatedMetrics.availability}%` }}
              />
            </div>
          </div>
          )}

          {/* Performance */}
          {calculatedMetrics.performance !== undefined && (
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Performance</span>
              <Zap className="w-4 h-4 text-gray-500" />
            </div>
            <div className="text-xl font-semibold">{Number(calculatedMetrics.performance ?? 0).toFixed(1)}%</div>
            <div className="h-2 bg-orange-50 rounded-full mt-2">
              <div
                className="h-full bg-orange-300 rounded-full"
                style={{ width: `${calculatedMetrics.performance}%` }}
              />
            </div>
          </div>
          )}

          {/* Quality */}
          {calculatedMetrics.qualityRate !== undefined && (
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Quality</span>
              <CheckCircle2 className="w-4 h-4 text-gray-500" />
            </div>
            <div className="text-xl font-semibold">{Number(calculatedMetrics.qualityRate ?? 0).toFixed(1)}%</div>
            <div className="h-2 bg-pink-50 rounded-full mt-2">
              <div
                className="h-full bg-pink-300 rounded-full"
                style={{ width: `${calculatedMetrics.qualityRate}%` }}
              />
            </div>
          </div>
          )}
        </div>

        {/* Production Lines Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {lines.map(line => {
            const StatusIcon = getStatusIcon(line.status);
            const efficiency = line.target > 0 ? (line.actual / line.target) * 100 : 0;
            const hasAlerts = (line.alerts || []).some(a => !a.acknowledged);
            const criticalAlert = (line.alerts || []).find(a => a.severity === 'critical' && !a.acknowledged);

            return (
              <div
                key={line.id}
                onClick={() => onLineClick?.(line)}
                className={`relative bg-white rounded-lg overflow-hidden cursor-pointer ${
                  criticalAlert && blinkingAlerts ? 'ring-4 ring-red-500' : ''
                }`}
              >
                {/* Status Banner */}
                <div className={`h-2 ${getStatusBgGradient(line.status)}`} />

                <div className="p-3">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{line.name}</h3>
                      <p className="text-gray-600 text-sm">{line.workOrderNumber || 'No active order'}</p>
                    </div>
                    <div className={`p-2 rounded-lg ${getStatusColor(line.status)}`}>
                      <StatusIcon className="w-4 h-4 text-gray-900" />
                    </div>
                  </div>

                  {/* Current Product */}
                  {line.currentProduct && (
                    <div className="mb-2 px-3 py-2 bg-gray-100 rounded-lg">
                      <p className="text-sm text-gray-600">Current Product</p>
                      <p className="text-gray-900 font-medium truncate">{line.currentProduct}</p>
                    </div>
                  )}

                  {/* Metrics */}
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <div>
                      <p className="text-gray-600 text-xs">Output</p>
                      <p className="text-xl font-semibold text-gray-900">{line.actual}</p>
                      <p className="text-xs text-gray-500">/ {line.target} target</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-xs">OEE</p>
                      <p className={`text-xl font-semibold ${
                        line.oee >= 85 ? 'text-green-700' : line.oee >= 70 ? 'text-yellow-700' : 'text-red-700'
                      }`}>
                        {Number(line.oee ?? 0).toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mb-2">
                    <div className="flex justify-between text-xs text-gray-600 mb-1">
                      <span>Progress</span>
                      <span>{efficiency.toFixed(1)}%</span>
                    </div>
                    <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          efficiency >= 100 ? 'bg-green-500' : efficiency >= 80 ? 'bg-blue-500' : 'bg-yellow-500'
                        }`}
                        style={{ width: `${Math.min(efficiency, 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 text-gray-600">
                      <Users className="w-4 h-4" />
                      <span>{line.operator || 'Unassigned'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-600">
                      <Timer className="w-4 h-4" />
                      <span>{line.cycleTime}s</span>
                    </div>
                  </div>

                  {/* Alert Badge */}
                  {hasAlerts && (
                    <div className="absolute top-4 right-4">
                      <div className={`w-3 h-3 rounded-full ${
                        criticalAlert ? 'bg-red-500' : 'bg-yellow-500'
                      } ${blinkingAlerts ? 'opacity-100' : 'opacity-50'}`} />
                    </div>
                  )}
                </div>

                {/* Active Alert Banner */}
                {criticalAlert && (
                  <div className={`px-3 py-2 bg-red-600 ${blinkingAlerts ? 'opacity-100' : 'opacity-80'}`}>
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                      <span className="text-sm font-medium truncate">{criticalAlert.message}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Recent Alerts */}
        {(criticalAlerts.length > 0 || warningAlerts.length > 0) && (
          <div className="mt-3 bg-white rounded-lg p-3">
            <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
              Recent Alerts
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {[...criticalAlerts, ...warningAlerts].slice(0, 10).map(alert => (
                <div
                  key={alert.id}
                  className={`flex items-center justify-between p-3 rounded-lg ${
                    alert.severity === 'critical' ? 'bg-red-50' : 'bg-yellow-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <AlertTriangle className={`w-5 h-5 ${
                      alert.severity === 'critical' ? 'text-red-700' : 'text-yellow-700'
                    }`} />
                    <div>
                      <p className="text-sm font-medium">{alert.message}</p>
                      <p className="text-xs text-gray-600">
                        {alert.timestamp.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} - {alert.type}
                      </p>
                    </div>
                  </div>
                  {onAlertAcknowledge && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAlertAcknowledge(alert.id, '');
                      }}
                    >
                      Acknowledge
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-3 py-2">
        <div className="flex items-center justify-between text-sm text-gray-600">
          <div suppressHydrationWarning>
            Last updated: <time suppressHydrationWarning>{lastRefresh.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time> • Auto-refresh: {refreshInterval / 1000}s
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span>Running</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-yellow-500" />
              <span>Changeover</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <span>Stopped</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-gray-500" />
              <span>Idle</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default AndonBoard;
