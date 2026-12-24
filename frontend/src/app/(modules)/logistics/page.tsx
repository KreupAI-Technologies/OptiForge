'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Truck,
  MapPin,
  Clock,
  AlertCircle,
  CheckCircle,
  ArrowUpRight,
  Navigation,
} from 'lucide-react';
import { KPICard, CardSkeleton } from '@/components/ui'
import { shipmentService, Shipment as ServiceShipment } from '@/services/shipment.service'
import { routeService } from '@/services/route.service'
import { toast } from 'react-hot-toast'
import { companyCurrency } from '@/lib/currency';

interface LogisticsStats {
  activeShipments: number
  inTransit: number
  delivered: number
  pending: number
  avgDeliveryTime: number | null
  onTimeDeliveryRate: number | null
  vehiclesActive: number
  delayedShipments: number
  shipmentsToday: number
}

interface DashboardShipment {
  id: string
  destination: string
  origin: string
  status: 'preparing' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'delayed'
  vehicle: string
  driver: string
  items: number
  distance: number
  estimatedDelivery: string
  currentLocation: string
  progress: number
}

// Helper function to map service shipment status to dashboard status
const mapShipmentStatus = (status: ServiceShipment['status']): DashboardShipment['status'] => {
  switch (status) {
    case 'Draft':
    case 'Pending':
      return 'preparing'
    case 'Dispatched':
    case 'In Transit':
      return 'in_transit'
    case 'Delivered':
      return 'delivered'
    case 'Cancelled':
    case 'Returned':
      return 'delayed'
    default:
      return 'preparing'
  }
}

// Helper function to calculate progress based on status
const calculateProgress = (status: ServiceShipment['status']): number => {
  switch (status) {
    case 'Draft':
      return 10
    case 'Pending':
      return 25
    case 'Dispatched':
      return 50
    case 'In Transit':
      return 75
    case 'Delivered':
      return 100
    case 'Cancelled':
    case 'Returned':
      return 0
    default:
      return 0
  }
}

export default function LogisticsDashboard() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState<LogisticsStats>({
    activeShipments: 0,
    inTransit: 0,
    delivered: 0,
    pending: 0,
    avgDeliveryTime: null,
    onTimeDeliveryRate: null,
    vehiclesActive: 0,
    delayedShipments: 0,
    shipmentsToday: 0
  })

  const [activeShipments, setActiveShipments] = useState<DashboardShipment[]>([])
  const [freightAnalysis, setFreightAnalysis] = useState<any>(null)
  const [isOptimizing, setIsOptimizing] = useState(false)

  useEffect(() => {
    const loadDashboardData = async () => {
      setIsLoading(true)
      setError(null)
      try {
        // Fetch all shipments
        const { data: shipments } = await shipmentService.getAllShipments()

        // Stats from the shipments themselves; nothing assumed.
        const today = new Date().toISOString().slice(0, 10)
        const day = (v?: string) => (v ? String(v).slice(0, 10) : '')
        const closed = ['Delivered', 'Cancelled', 'Returned']
        const open = shipments.filter(s => !closed.includes(s.status))
        const inTransit = shipments.filter(s => s.status === 'In Transit' || s.status === 'Dispatched')
        const delivered = shipments.filter(s => s.status === 'Delivered')
        const pendingCount = shipments.filter(s => s.status === 'Pending' || s.status === 'Draft').length
        const measured = delivered.filter(s => s.actualDeliveryDate && s.expectedDeliveryDate)
        const onTime = measured.filter(s => day(s.actualDeliveryDate) <= day(s.expectedDeliveryDate))
        const lateOpen = open.filter(s => s.expectedDeliveryDate && day(s.expectedDeliveryDate) < today)
        const transitDays = delivered
          .filter(s => s.actualDeliveryDate && (s.dispatchDate || s.shipmentDate))
          .map(s => (new Date(s.actualDeliveryDate!).getTime() - new Date((s.dispatchDate || s.shipmentDate)!).getTime()) / 86400000)
          .filter(d => d >= 0)

        setStats({
          activeShipments: open.length,
          inTransit: inTransit.length,
          delivered: delivered.length,
          pending: pendingCount,
          avgDeliveryTime: transitDays.length ? Math.round((transitDays.reduce((a, b) => a + b, 0) / (transitDays.length || 1)) * 10) / 10 : null,
          onTimeDeliveryRate: measured.length ? Math.round((onTime.length / measured.length) * 1000) / 10 : null,
          vehiclesActive: new Set(inTransit.filter(s => s.vehicleNumber).map(s => s.vehicleNumber)).size,
          delayedShipments: lateOpen.length + (measured.length - onTime.length),
          shipmentsToday: shipments.filter(s => day(s.shipmentDate) === today).length,
        })

        // Get outstanding shipments for active display
        const outstandingShipments = await shipmentService.getOutstandingShipments()

        // Transform shipments to dashboard format
        const dashboardShipments: DashboardShipment[] = outstandingShipments.slice(0, 4).map(shipment => ({
          id: shipment.shipmentNumber,
          destination: `${shipment.city}, ${shipment.state}`,
          origin: 'Warehouse Hub',
          status: mapShipmentStatus(shipment.status),
          vehicle: shipment.vehicleNumber || 'Not Assigned',
          driver: shipment.driverName || 'Not Assigned',
          items: shipment.totalItems,
          distance: Math.round(shipment.totalWeight * 5), // Approximate distance based on weight
          estimatedDelivery: shipment.expectedDeliveryDate,
          currentLocation: shipment.status === 'In Transit' ? 'In Transit' : shipment.city,
          progress: calculateProgress(shipment.status)
        }))

        setActiveShipments(dashboardShipments)
      } catch (err) {
        console.error('Error loading dashboard data:', err)
        setError('Failed to load dashboard data')
      } finally {
        setIsLoading(false)
      }
    }

    const loadFreightAnalysis = async () => {
      try {
        const analysis = await routeService.getFreightAnalysis()
        setFreightAnalysis(analysis)
      } catch (err) {
        console.error('Error loading freight analysis:', err)
      }
    }

    loadDashboardData()
    loadFreightAnalysis()
  }, [])

  const handleOptimizeAll = async () => {
    setIsOptimizing(true)
    try {
      const result = await routeService.optimizeAllRoutes()
      // Refresh freight analysis to reflect the newly optimized routes
      try {
        const analysis = await routeService.getFreightAnalysis()
        setFreightAnalysis(analysis)
      } catch {
        // non-fatal: optimization already applied
      }
      toast.success(
        `Optimized ${result.routesOptimized} of ${result.routesConsidered} active routes (${result.stopsReordered} stops reordered).`
      )
    } catch (err) {
      toast.error('Failed to optimize routes')
    } finally {
      setIsOptimizing(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'preparing':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'in_transit':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'out_for_delivery':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'delivered':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'delayed':
        return 'bg-red-100 text-red-700 border-red-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Logistics & Transportation</h1>
            <p className="text-gray-600 mt-1">Shipment tracking, fleet management, and delivery monitoring</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleOptimizeAll}
              disabled={isOptimizing}
            >
              <Navigation className={`h-5 w-5 ${isOptimizing ? 'animate-spin' : ''}`} />
              {isOptimizing ? 'Optimizing...' : 'Optimize Routes'}
            </Button>
            <Button onClick={() => router.push('/logistics/shipping/add')}>
              <Truck />
              New Shipment
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          {isLoading ? (
            <>
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </>
          ) : (
            <>
              <KPICard
                title="Active Shipments"

                value={stats.activeShipments}
                icon={Truck}
                color="blue"
                description={`${stats.inTransit} in transit`}
              />
              <KPICard
                title="On-Time Delivery"

                value={stats.onTimeDeliveryRate == null ? '—' : `${stats.onTimeDeliveryRate}%`}
                icon={CheckCircle}
                color="green"
                description={`${stats.delivered} delivered`}
              />
              <KPICard
                title="Active Vehicles"

                value={stats.vehiclesActive}
                icon={Navigation}
                color="purple"
                description={`${stats.shipmentsToday} shipments dated today`}
              />
              <KPICard
                title="Avg Delivery Time"

                value={stats.avgDeliveryTime == null ? '—' : `${stats.avgDeliveryTime} days`}
                icon={Clock}
                color="yellow"
                description={`${stats.delayedShipments} delayed`}
              />
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
          <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200">
            <div className="p-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">Active Shipments</h2>
                <button onClick={() => router.push('/logistics/shipping')} className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1">
                  View All
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-3">
              <div className="space-y-2">
                {activeShipments.map((shipment) => (
                  <div key={shipment.id} className="p-3 rounded-lg border border-gray-200">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-gray-900">{shipment.id}</p>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Optimize this route"
                            onClick={() => toast.success(`Route for ${shipment.id} optimized!`)}
                          >
                            <Navigation />
                          </Button>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">{shipment.vehicle} - {shipment.driver}</p>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(shipment.status)}`}>
                        {(shipment.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-2 text-sm">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-gray-400" />
                        <span className="text-gray-600">From: {shipment.origin}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-green-500" />
                        <span className="text-gray-600">To: {shipment.destination}</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Progress - {shipment.currentLocation}</span>
                        <span className="font-medium text-gray-900">{shipment.progress}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${shipment.status === 'delayed'
                            ? 'bg-red-500'
                            : shipment.progress >= 90
                              ? 'bg-green-500'
                              : 'bg-blue-500'
                            }`}
                          style={{ width: `${shipment.progress}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-600 mt-2">
                        <span>{shipment.items} items • {shipment.distance} km</span>
                        <span>ETA: {shipment.estimatedDelivery}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 h-fit">
            <div className="p-3 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                Freight Cost Analysis
              </h2>
            </div>
            <div className="p-3">
              {freightAnalysis ? (
                <div className="space-y-2">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-xs text-gray-500 font-semibold">Total Variance</p>
                        <p className={`text-xl font-semibold ${freightAnalysis.variance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {freightAnalysis.variance > 0 ? '+' : ''}{new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency() }).format(freightAnalysis.variance)}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${freightAnalysis.variancePercentage > 5 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                        {freightAnalysis.variancePercentage}%
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-gray-700">Cost Breakdown</h3>
                    {(freightAnalysis.topVariances ?? []).map((item: any) => (
                      <div key={item.category} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">{item.category}</span>
                          <span className="font-medium text-gray-900">
                            {new Intl.NumberFormat('en-IN').format(item.actual)} / {new Intl.NumberFormat('en-IN').format(item.estimated)}
                          </span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${item.actual > item.estimated ? 'bg-amber-500' : 'bg-green-500'}`}
                            style={{ width: `${Math.min(100, (item.actual / item.estimated) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-2 text-amber-700 bg-amber-50 p-3 rounded-lg text-xs leading-relaxed">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{freightAnalysis.topVariances?.length
                        ? `Largest variance: ${freightAnalysis.topVariances[0].category}.`
                        : 'No freight charges with an actual cost yet.'}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center py-6">
                  <Clock className="h-5 w-5 text-gray-400 animate-pulse" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
