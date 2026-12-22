'use client';

import { percentOf } from '@/lib/date-text';
import React, { useState, useMemo } from 'react';
import {
  Clock,
  Package,
  Truck,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Calendar,
  TrendingUp,
  TrendingDown,
  Filter,
  ChevronDown,
  ChevronUp,
  MapPin,
  ArrowRight,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

// ============================================================================
// Types
// ============================================================================

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'in-transit' | 'delivered' | 'delayed';
export type MilestoneStatus = 'completed' | 'current' | 'upcoming' | 'delayed' | 'skipped';

export interface Milestone {
  id: string;
  name: string;
  expectedDate: string;
  actualDate?: string;
  status: MilestoneStatus;
  location?: string;
  notes?: string;
}

export interface Order {
  id: string;
  poNumber: string;
  vendor: string;
  item: string;
  quantity: number;
  orderDate: string;
  expectedDelivery: string;
  actualDelivery?: string;
  status: OrderStatus;
  leadTimeDays: number;
  actualLeadTimeDays?: number;
  variance: number;
  milestones: Milestone[];
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface LeadTimeStats {
  avgLeadTime: number;
  avgVariance: number;
  onTimeRate: number;
  delayedCount: number;
}

export interface LeadTimeTimelineProps {
  /** Committed purchase orders as timelines (supply-chain-insights leadTimeOrders). */
  orders: Order[];
  loading?: boolean;
  onOrderClick?: (order: Order) => void;
  onMilestoneClick?: (order: Order, milestone: Milestone) => void;
}

const getStatusColor = (status: OrderStatus) => {
  switch (status) {
    case 'delivered':
      return 'text-green-600';
    case 'in-transit':
    case 'shipped':
      return 'text-blue-600';
    case 'processing':
      return 'text-amber-600';
    case 'delayed':
      return 'text-red-600';
    case 'pending':
      return 'text-gray-500';
  }
};

const getStatusBgColor = (status: OrderStatus) => {
  switch (status) {
    case 'delivered':
      return 'bg-green-100 dark:bg-green-900/30';
    case 'in-transit':
    case 'shipped':
      return 'bg-blue-100 dark:bg-blue-900/30';
    case 'processing':
      return 'bg-amber-100 dark:bg-amber-900/30';
    case 'delayed':
      return 'bg-red-100 dark:bg-red-900/30';
    case 'pending':
      return 'bg-gray-100 dark:bg-gray-700';
  }
};

const getMilestoneColor = (status: MilestoneStatus) => {
  switch (status) {
    case 'completed':
      return 'bg-green-500';
    case 'current':
      return 'bg-blue-500';
    case 'upcoming':
      return 'bg-gray-300 dark:bg-gray-600';
    case 'delayed':
      return 'bg-red-500';
    case 'skipped':
      return 'bg-gray-400';
  }
};

const getPriorityBadge = (priority: Order['priority']) => {
  const styles = {
    low: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
    medium: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    high: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    critical: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  };
  return styles[priority];
};

// ============================================================================
// Stats Component
// ============================================================================

function LeadTimeStatsBar({ orders }: { orders: Order[] }) {
  const stats = useMemo(() => {
    const n = orders.length;
    const delivered = orders.filter(o => o.actualLeadTimeDays != null);
    const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / (xs.length || 1)) * 10) / 10 : null);
    const avgLeadTime = avg(orders.map(o => o.leadTimeDays)) ?? '—';
    const avgActualLeadTime = avg(delivered.map(o => o.actualLeadTimeDays as number)) ?? '—';
    // On-time rate over delivered orders only; open orders have no outcome yet.
    const onTime = delivered.filter(o => o.variance <= 0).length;
    const delayed = orders.filter(o => o.status === 'delayed' || o.variance > 0).length;
    const avgVariance = avg(orders.filter(o => o.variance !== 0 || o.actualLeadTimeDays != null).map(o => o.variance)) ?? 0;

    return {
      avgLeadTime,
      avgActualLeadTime,
      onTimeRate: delivered.length ? percentOf(onTime, delivered.length) : '—',
      delayed,
      avgVariance,
      n,
    };
  }, [orders]);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 mb-3">
      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center gap-3">
            <Clock className="w-8 h-8 text-blue-500" />
            <div>
              <p className="text-2xl font-bold">{stats.avgLeadTime}</p>
              <p className="text-xs text-gray-500">Avg Lead Time (days)</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center gap-3">
            <Package className="w-8 h-8 text-purple-500" />
            <div>
              <p className="text-2xl font-bold">{stats.avgActualLeadTime}</p>
              <p className="text-xs text-gray-500">Actual Avg (days)</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-8 h-8 text-green-500" />
            <div>
              <p className="text-2xl font-bold text-green-600">{stats.onTimeRate}{typeof stats.onTimeRate === 'number' ? '%' : ''}</p>
              <p className="text-xs text-gray-500">On-Time Rate</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-8 h-8 text-red-500" />
            <div>
              <p className="text-2xl font-bold text-red-600">{stats.delayed}</p>
              <p className="text-xs text-gray-500">Delayed Orders</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center gap-3">
            {stats.avgVariance > 0 ? (
              <TrendingUp className="w-8 h-8 text-red-500" />
            ) : (
              <TrendingDown className="w-8 h-8 text-green-500" />
            )}
            <div>
              <p className={`text-2xl font-bold ${stats.avgVariance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                {stats.avgVariance > 0 ? '+' : ''}{stats.avgVariance}
              </p>
              <p className="text-xs text-gray-500">Avg Variance (days)</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Milestone Timeline Component
// ============================================================================

function MilestoneTimeline({
  milestones,
  onMilestoneClick,
}: {
  milestones: Milestone[];
  onMilestoneClick?: (milestone: Milestone) => void;
}) {
  return (
    <div className="relative">
      {/* Timeline line */}
      <div className="absolute top-4 left-4 right-4 h-0.5 bg-gray-200 dark:bg-gray-700" />

      {/* Milestones */}
      <div className="relative flex justify-between">
        {milestones.map((milestone, index) => {
          const isFirst = index === 0;
          const isLast = index === milestones.length - 1;

          return (
            <div
              key={milestone.id}
              className="flex flex-col items-center cursor-pointer group"
              style={{ width: `${100 / milestones.length}%` }}
              onClick={() => onMilestoneClick?.(milestone)}
            >
              {/* Dot */}
              <div className={`relative z-10 w-8 h-8 rounded-full ${getMilestoneColor(milestone.status)} flex items-center justify-center`}>
                {milestone.status === 'completed' && <CheckCircle className="w-4 h-4 text-white" />}
                {milestone.status === 'current' && <Truck className="w-4 h-4 text-white animate-pulse" />}
                {milestone.status === 'delayed' && <AlertTriangle className="w-4 h-4 text-white" />}
                {milestone.status === 'upcoming' && <Clock className="w-4 h-4 text-gray-500" />}
              </div>

              {/* Label */}
              <div className="mt-2 text-center">
                <p className="text-xs font-medium text-gray-900 dark:text-white truncate max-w-[80px]">
                  {milestone.name}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {milestone.expectedDate}
                </p>
                {milestone.actualDate && milestone.actualDate !== milestone.expectedDate && (
                  <p className={`text-xs mt-0.5 ${milestone.status === 'delayed' ? 'text-red-600' : 'text-green-600'}`}>
                    Actual: {milestone.actualDate}
                  </p>
                )}
              </div>

              {/* Tooltip */}
              {milestone.notes && (
                <div className="absolute top-full mt-8 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20">
                  {milestone.notes}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// Order Card Component
// ============================================================================

function OrderCard({
  order,
  onOrderClick,
  onMilestoneClick,
}: {
  order: Order;
  onOrderClick?: (order: Order) => void;
  onMilestoneClick?: (order: Order, milestone: Milestone) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(order.status === 'delayed' || order.priority === 'critical');

  const StatusIcon = order.status === 'delivered' ? CheckCircle :
    order.status === 'delayed' ? XCircle :
    order.status === 'in-transit' ? Truck : Package;

  return (
    <Card className={`${order.status === 'delayed' ? 'border-red-300 dark:border-red-700' : ''}`}>
      <CardContent className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-2">
            <div className={`p-2 rounded-lg ${getStatusBgColor(order.status)}`}>
              <StatusIcon className={`w-6 h-6 ${getStatusColor(order.status)}`} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4
                  className="font-semibold text-gray-900 dark:text-white cursor-pointer hover:text-blue-600 transition-colors"
                  onClick={() => onOrderClick?.(order)}
                >
                  {order.poNumber}
                </h4>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${getPriorityBadge(order.priority)}`}>
                  {(order.priority ?? '').toUpperCase()}
                </span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusBgColor(order.status)} ${getStatusColor(order.status)}`}>
                  {(order.status ?? '').replace('-', ' ').toUpperCase()}
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-1">{order.vendor}</p>
              <p className="text-sm text-gray-700 dark:text-gray-300">{order.item} × {(order.quantity ?? 0).toLocaleString()}</p>
            </div>
          </div>

          <div className="text-right">
            <div className="flex items-center gap-2">
              <div>
                <p className="text-xs text-gray-500">Lead Time</p>
                <p className="font-semibold">{order.leadTimeDays} days</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Variance</p>
                <p className={`font-semibold ${order.variance > 0 ? 'text-red-600' : order.variance < 0 ? 'text-green-600' : 'text-gray-600'}`}>
                  {order.variance > 0 ? '+' : ''}{order.variance} days
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Expected</p>
                <p className="font-semibold">{order.expectedDelivery}</p>
              </div>
              {order.actualDelivery && (
                <div>
                  <p className="text-xs text-gray-500">Actual</p>
                  <p className={`font-semibold ${order.variance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {order.actualDelivery}
                  </p>
                </div>
              )}
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>{order.orderDate}</span>
            <span>{order.expectedDelivery}</span>
          </div>
          <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
            {(() => {
              const completed = (order.milestones ?? []).filter(m => m.status === 'completed').length;
              const progress = (completed / (order.milestones ?? []).length) * 100;
              return (
                <div
                  className={`h-full rounded-full transition-all ${
                    order.status === 'delayed' ? 'bg-red-500' :
                    order.status === 'delivered' ? 'bg-green-500' : 'bg-blue-500'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              );
            })()}
          </div>
        </div>

        {/* Expanded Timeline */}
        {isExpanded && (
          <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
            <MilestoneTimeline
              milestones={order.milestones}
              onMilestoneClick={(m) => onMilestoneClick?.(order, m)}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Gantt-style Timeline View
// ============================================================================

function GanttView({ orders, onOrderClick }: { orders: Order[]; onOrderClick?: (order: Order) => void }) {
  if (orders.length === 0) return null;
  // Find date range
  const allDates = orders.flatMap(o => [o.orderDate, o.expectedDelivery, o.actualDelivery].filter(Boolean)) as string[];
  const minDate = new Date(Math.min(...allDates.map(d => new Date(d).getTime())));
  const maxDate = new Date(Math.max(...allDates.map(d => new Date(d).getTime())));
  const totalDays = Math.ceil((maxDate.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24)) + 7;

  const getPosition = (dateStr: string) => {
    const date = new Date(dateStr);
    const days = Math.ceil((date.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24));
    return (days / totalDays) * 100;
  };

  const getWidth = (startDate: string, endDate: string) => {
    return getPosition(endDate) - getPosition(startDate);
  };

  // Generate week markers
  const weeks: Date[] = [];
  const current = new Date(minDate);
  while (current <= maxDate) {
    weeks.push(new Date(current));
    current.setDate(current.getDate() + 7);
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Lead Time Gantt View</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div className="min-w-[800px]">
            {/* Header with dates */}
            <div className="flex border-b border-gray-200 dark:border-gray-700 pb-2 mb-2">
              <div className="w-48 flex-shrink-0 text-sm font-medium text-gray-500">Order</div>
              <div className="flex-1 relative h-6">
                {weeks.map((week, i) => (
                  <div
                    key={i}
                    className="absolute text-xs text-gray-400"
                    style={{ left: `${getPosition(week.toISOString().split('T')[0])}%` }}
                  >
                    {week.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </div>
                ))}
              </div>
            </div>

            {/* Order bars */}
            <div className="space-y-3">
              {orders.map(order => (
                <div key={order.id} className="flex items-center">
                  <div className="w-48 flex-shrink-0">
                    <p
                      className="text-sm font-medium truncate cursor-pointer hover:text-blue-600"
                      onClick={() => onOrderClick?.(order)}
                    >
                      {order.poNumber}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{order.vendor}</p>
                  </div>
                  <div className="flex-1 relative h-8">
                    {/* Expected bar */}
                    <div
                      className="absolute h-6 bg-gray-200 dark:bg-gray-700 rounded top-1"
                      style={{
                        left: `${getPosition(order.orderDate)}%`,
                        width: `${getWidth(order.orderDate, order.expectedDelivery)}%`,
                      }}
                    />

                    {/* Actual/Progress bar */}
                    <div
                      className={`absolute h-6 rounded top-1 ${
                        order.status === 'delayed' ? 'bg-red-500' :
                        order.status === 'delivered' ? 'bg-green-500' : 'bg-blue-500'
                      }`}
                      style={{
                        left: `${getPosition(order.orderDate)}%`,
                        width: `${getWidth(order.orderDate, order.actualDelivery || order.expectedDelivery) * ((order.milestones ?? []).filter(m => m.status === 'completed').length / (order.milestones ?? []).length)}%`,
                      }}
                    />

                    {/* Today marker */}
                    <div
                      className="absolute w-0.5 h-8 bg-indigo-500 top-0"
                      style={{ left: `${getPosition(new Date().toISOString().split('T')[0])}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Main Component
// ============================================================================

export function LeadTimeTimeline({
  orders,
  loading = false,
  onOrderClick,
  onMilestoneClick,
}: LeadTimeTimelineProps) {
  const [viewMode, setViewMode] = useState<'list' | 'gantt'>('list');
  const [filterStatus, setFilterStatus] = useState<OrderStatus | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<Order['priority'] | 'all'>('all');

  const filteredOrders = useMemo(() => {
    let result = [...orders];

    if (filterStatus !== 'all') {
      result = result.filter(o => o.status === filterStatus);
    }

    if (filterPriority !== 'all') {
      result = result.filter(o => o.priority === filterPriority);
    }

    // Sort by variance (delays first)
    result.sort((a, b) => b.variance - a.variance);

    return result;
  }, [orders, filterStatus, filterPriority]);

  if (loading && orders.length === 0) {
    return (
      <Card>
        <CardContent className="h-[400px] flex items-center justify-center">
          <Clock className="w-8 h-8 animate-spin text-gray-400" />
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
              <Calendar className="w-5 h-5 text-blue-600" />
              Lead Time Tracking
            </CardTitle>

            <div className="flex items-center gap-3">
              <div className="flex rounded-lg border border-gray-300 dark:border-gray-600 overflow-hidden">
                <button
                  className={`px-3 py-1.5 text-sm ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-gray-800'}`}
                  onClick={() => setViewMode('list')}
                >
                  List
                </button>
                <button
                  className={`px-3 py-1.5 text-sm ${viewMode === 'gantt' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-gray-800'}`}
                  onClick={() => setViewMode('gantt')}
                >
                  Gantt
                </button>
              </div>

              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value as OrderStatus | 'all')}
                className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="shipped">Shipped</option>
                <option value="in-transit">In Transit</option>
                <option value="delivered">Delivered</option>
                <option value="delayed">Delayed</option>
              </select>

              <select
                value={filterPriority}
                onChange={e => setFilterPriority(e.target.value as Order['priority'] | 'all')}
                className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm"
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <LeadTimeStatsBar orders={orders} />
        </CardContent>
      </Card>

      {/* Timeline View */}
      {viewMode === 'gantt' ? (
        <GanttView orders={filteredOrders} onOrderClick={onOrderClick} />
      ) : (
        <div className="space-y-2">
          {filteredOrders.map(order => (
            <OrderCard
              key={order.id}
              order={order}
              onOrderClick={onOrderClick}
              onMilestoneClick={onMilestoneClick}
            />
          ))}
        </div>
      )}

      {filteredOrders.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            {orders.length === 0 ? 'No committed purchase orders yet.' : 'No orders match the selected filters'}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
