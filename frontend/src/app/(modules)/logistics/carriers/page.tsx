'use client';

import { percentOf } from '@/lib/date-text';
import { dateText } from '@/lib/date-text';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { currencySign } from '@/lib/currency';
import { LogisticsService } from '@/services/logistics.service';
import { toast } from '@/hooks/use-toast';
import {
  Search,
  Filter,
  Download,
  Plus,
  Edit2,
  Trash2,
  Truck,
  Mail,
  Phone,
  Star,
  TrendingUp,
  Package,
  Banknote,
  Award,
  Ship,
  Plane,
  Train,
  Clock,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  BarChart3,
  Users,
} from 'lucide-react';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { lookup } from '@/lib/lookup';
import { ListSelect } from '@/components/ui/ListSelect';

// Carrier Interface
interface Carrier {
  id: string;
  carrier_id: string;
  name: string;
  carrier_type: 'courier' | 'freight' | 'air' | 'sea' | 'rail';
  contact_person: string;
  contact_number: string;
  email: string;
  address: string;
  on_time_percentage: number;
  average_cost_per_shipment: number;
  total_shipments: number;
  active_shipments: number;
  rating: number;
  established_date: string;
  service_areas: string[];
  status: 'active' | 'inactive' | 'suspended';
  contract_type: 'Long-term' | 'Short-term' | 'Per-shipment';
  insurance_coverage: number;
  notes: string;
  last_shipment_date: string;
}

export default function LogisticsCarriersPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const router = useRouter();
  const [typeFilter, setTypeFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Carriers data (wired to NestJS transport-companies endpoint)
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Add / Edit modal state
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCarriers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await LogisticsService.getTransportCompanies();
      const list = Array.isArray(res) ? res : ((res as any)?.data ?? (res as any)?.items ?? []);
      const mapped: Carrier[] = (list as any[]).map((r, i) => ({
        id: String(r.id ?? r.transportCompanyId ?? i),
        carrier_id: r.companyCode ?? `CAR-${i + 1}`,
        name: r.name ?? r.companyName ?? 'Unknown Carrier',
        carrier_type: (r.companyType ?? 'freight') as Carrier['carrier_type'],
        contact_person: r.contactPersonName ?? '',
        contact_number: r.contactPersonPhone ?? r.phone ?? '',
        email: r.contactPersonEmail ?? r.email ?? '',
        address: [r.address, r.city, r.state].filter(Boolean).join(', '),
        on_time_percentage: Number(r.onTimeDeliveryRate ?? percentOf(Number(r.onTimeDeliveries ?? 0), Number(r.totalShipmentsHandled ?? 0))),
        average_cost_per_shipment: Number(r.totalShipmentsHandled > 0 ? Number(r.totalBusinessValue ?? 0) / Number(r.totalShipmentsHandled) : 0),
        total_shipments: Number(r.totalShipmentsHandled ?? 0),
        active_shipments: Number(r.activeShipments ?? 0),
        rating: Number(r.performanceRating ?? 0),
        established_date: r.contractStartDate ?? r.createdAt ?? '',
        service_areas: Array.isArray(r.serviceAreas) ? r.serviceAreas : (r.serviceAreas ? [r.serviceAreas] : []),
        status: String(r.status ?? 'active').toLowerCase() as Carrier['status'],
        contract_type: (r.contractType ?? 'Per-shipment') as Carrier['contract_type'],
        insurance_coverage: Number(r.insuranceCoverage ?? 0),
        notes: r.notes ?? '',
        last_shipment_date: r.lastShipmentDate ?? '',
      }));
      setCarriers(mapped);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load carriers');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { loadCarriers(); }, [loadCarriers]);

  // Calculate stats
  const stats = {
    activeCarriers: carriers.filter(c => c.status === 'active').length,
    avgOnTimeRate: (carriers.filter(c => c.status === 'active').reduce((sum, c) => sum + (Number(c.on_time_percentage) || 0), 0) / (carriers.filter(c => c.status === 'active').length || 1)).toFixed(1),
    totalShipments: carriers.reduce((sum, c) => sum + (Number(c.total_shipments) || 0), 0),
    avgCostPerShipment: Math.round(carriers.reduce((sum, c) => sum + (Number(c.average_cost_per_shipment) || 0), 0) / (carriers.length || 1)),
    activeShipments: carriers.reduce((sum, c) => sum + (Number(c.active_shipments) || 0), 0),
    topRated: carriers.filter(c => c.rating >= 4.5).length
  };

  // Filter carriers
  const filteredCarriers = carriers.filter(carrier => {
    const matchesSearch =
      (carrier.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (carrier.carrier_id ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (carrier.contact_person ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (carrier.email ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = typeFilter === 'all' || carrier.carrier_type === typeFilter;
    const matchesStatus = statusFilter === 'all' || carrier.status === statusFilter;
    const matchesRating = ratingFilter === 'all' ||
      (ratingFilter === '5' && carrier.rating === 5) ||
      (ratingFilter === '4' && carrier.rating >= 4 && carrier.rating < 5) ||
      (ratingFilter === '3' && carrier.rating >= 3 && carrier.rating < 4);

    return matchesSearch && matchesType && matchesRating && matchesStatus;
  });

  // Pagination

  // Handler Functions
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadCarriers();
      toast({ title: 'Refreshed', description: 'Carrier data reloaded from the server.', variant: 'success' });
    } catch (error) {
      toast({ title: 'Refresh failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleExportCarriers = () => {
    setIsExporting(true);
    try {
      // Prepare CSV content with comprehensive carrier data
      const csvHeaders = [
        'Carrier ID',
        'Name',
        'Type',
        'Contact Person',
        'Contact Number',
        'Email',
        'Address',
        'Service Areas',
        'On-Time Percentage',
        'Average Cost per Shipment',
        'Total Shipments',
        'Active Shipments',
        'Rating',
        'Established Date',
        'Last Shipment Date',
        'Status',
        'Contract Type',
        'Insurance Coverage',
        'Notes'
      ].join(',');

      const csvRows = filteredCarriers.map(carrier =>
        [
          carrier.carrier_id,
          `"${carrier.name}"`,
          carrier.carrier_type,
          `"${carrier.contact_person}"`,
          carrier.contact_number,
          carrier.email,
          `"${carrier.address}"`,
          `"${(carrier.service_areas ?? []).join('; ')}"`,
          carrier.on_time_percentage,
          carrier.average_cost_per_shipment,
          carrier.total_shipments,
          carrier.active_shipments,
          carrier.rating,
          carrier.established_date,
          carrier.last_shipment_date,
          carrier.status,
          carrier.contract_type,
          carrier.insurance_coverage,
          `"${carrier.notes}"`
        ].join(',')
      );

      const csvContent = [csvHeaders, ...csvRows].join('\n');

      // Create and download CSV file
      const blob = new Blob([neutralizeCsvFormulas(csvContent)], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `carriers_export_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({ title: 'Export complete', description: `Exported ${filteredCarriers.length} carriers to CSV.`, variant: 'success' });
    } catch (error) {
      toast({ title: 'Export failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleEditCarrier = (carrier: Carrier) => {
    router.push(`/logistics/carriers/edit/${carrier.id}`);
  };

  const handleDeleteCarrier = async (carrier: Carrier) => {
    if (carrier.active_shipments > 0) {
      toast({
        title: 'Cannot delete carrier',
        description: `${carrier.name} has ${carrier.active_shipments} active shipment(s). Complete or reassign them first.`,
        variant: 'destructive',
      });
      return;
    }
    const confirmDelete = window.confirm(
      `Delete carrier "${carrier.name}" (${carrier.carrier_id})?\n\nThis action cannot be undone.`
    );
    if (!confirmDelete) return;

    setDeletingId(carrier.id);
    try {
      await LogisticsService.deleteTransportCompany(carrier.id);
      toast({ title: 'Carrier deleted', description: `${carrier.name} was removed.`, variant: 'success' });
      await loadCarriers();
    } catch (error) {
      toast({ title: 'Delete failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setDeletingId(null);
    }
  };

  // Rating stars component
  const RatingStars = ({ rating }: { rating: number }) => {
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-4 h-4 ${
              star <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'
            }`}
          />
        ))}
        <span className="text-sm text-gray-600 ml-1">({rating})</span>
      </div>
    );
  };

  // Type badge component
  const TypeBadge = ({ type }: { type: Carrier['carrier_type'] }) => {
    const config = {
      courier: { icon: Package, color: 'blue', label: 'Courier' },
      freight: { icon: Truck, color: 'green', label: 'Freight' },
      air: { icon: Plane, color: 'purple', label: 'Air' },
      sea: { icon: Ship, color: 'cyan', label: 'Sea' },
      rail: { icon: Train, color: 'orange', label: 'Rail' }
    };

    const { icon: Icon, color, label } = lookup(config, type);

    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-${color}-100 text-${color}-800 border border-${color}-200`}>
        <Icon className="w-3 h-3" />
        {label}
      </span>
    );
  };

  // Status badge component
  const StatusBadge = ({ status }: { status: Carrier['status'] }) => {
    const styles = {
      active: 'bg-green-100 text-green-800 border-green-200',
      inactive: 'bg-gray-100 text-gray-800 border-gray-200',
      suspended: 'bg-red-100 text-red-800 border-red-200'
    };

    const icons = {
      active: CheckCircle,
      inactive: Clock,
      suspended: AlertCircle
    };

    const Icon = lookup(icons, status);

    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${styles[status]}`}>
        <Icon className="w-3 h-3" />
        {status.toUpperCase()}
      </span>
    );
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Logistics Carriers Management</h1>
          <p className="text-sm text-gray-500 mt-1">Manage carrier partners, performance metrics, and service agreements</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button
            onClick={() => router.push('/logistics/carriers/add')}
          >
            <Plus />
            Add Carrier
          </Button>
        </div>
      </div>

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
          {loadError}
        </div>
      )}
      {isLoading && (
        <div className="bg-blue-50 border border-blue-200 text-blue-700 px-3 py-2 rounded-lg text-sm">
          Loading carriers...
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Carriers</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{stats.activeCarriers}</p>
              <p className="text-xs text-gray-500 mt-1">Out of {carriers.length} total</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Truck className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">On-Time Delivery Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{stats.avgOnTimeRate}%</p>
              <p className="text-xs text-gray-500 mt-1">Average across all carriers</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Shipments</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{(stats.totalShipments ?? 0).toLocaleString()}</p>
              <p className="text-xs text-gray-500 mt-1">All-time total</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Additional Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Cost per Shipment</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{stats.avgCostPerShipment}</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Shipments</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activeShipments}</p>
            </div>
            <BarChart3 className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Top-Rated Carriers</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.topRated}</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2">
            {/* Search */}
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search carriers by name, ID, contact person, email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            {/* Type Filter */}
            <div className="relative">
              <Filter className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <ListSelect list="logistics_carriers_type" keepEmpty
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
              </ListSelect>
            </div>

            {/* Status Filter */}
            <div className="relative">
              <CheckCircle className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            {/* Rating Filter */}
            <div className="relative">
              <Star className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <select
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value)}
                className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Ratings</option>
                <option value="5">5 Stars</option>
                <option value="4">4+ Stars</option>
                <option value="3">3+ Stars</option>
              </select>
            </div>

            {/* Export Button */}
            <Button
              variant="outline"
              onClick={handleExportCarriers}
              disabled={isExporting}
            >
              <Download />
              {isExporting ? 'Exporting...' : 'Export'}
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Carrier Details
                </th>
                <th>
                  Type
                </th>
                <th>
                  Contact Info
                </th>
                <th>
                  Performance
                </th>
                <th>
                  Shipments
                </th>
                <th>
                  Average Cost
                </th>
                <th>
                  Rating
                </th>
                <th>
                  Contract
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCarriers.map((carrier) => (
                <tr key={carrier.id}>
                  <td>
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-gray-400" />
                      <div>
                        <div className="font-medium text-gray-900">{carrier.name}</div>
                        <div className="text-xs text-gray-500">{carrier.carrier_id}</div>
                        <div className="text-xs text-gray-400">{carrier.address}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <TypeBadge type={carrier.carrier_type} />
                  </td>
                  <td>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Users className="w-3 h-3 text-gray-400" />
                        <span className="text-xs text-gray-900">{carrier.contact_person}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-3 h-3 text-gray-400" />
                        <span className="text-xs text-gray-600">{carrier.contact_number}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-3 h-3 text-gray-400" />
                        <span className="text-xs text-gray-600">{carrier.email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${
                        carrier.on_time_percentage >= 90 ? 'bg-green-500' :
                        carrier.on_time_percentage >= 80 ? 'bg-yellow-500' : 'bg-red-500'
                      }`}></div>
                      <div>
                        <div className="font-medium text-gray-900">{carrier.on_time_percentage}%</div>
                        <div className="text-xs text-gray-500">On-time</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{carrier.total_shipments}</div>
                      <div className="text-xs text-gray-500">Total</div>
                      <div className="text-xs text-blue-600">{carrier.active_shipments} active</div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <Banknote className="w-3 h-3 text-gray-400" />
                      <span className="text-gray-900">{currencySign()}{carrier.average_cost_per_shipment.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                    </div>
                  </td>
                  <td>
                    <RatingStars rating={carrier.rating} />
                  </td>
                  <td>
                    <div>
                      <div className="text-xs text-gray-900">{carrier.contract_type}</div>
                      <div className="text-xs text-gray-500">Since {dateText(carrier.established_date)}</div>
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={carrier.status} />
                  </td>
                  <td className="text-gray-500">
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEditCarrier(carrier)}
                        className="h-7 w-7"
                        title="Edit Carrier"
                      >
                        <Edit2 />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteCarrier(carrier)}
                        disabled={deletingId === carrier.id}
                        className="h-7 w-7"
                        title="Delete Carrier"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>

    </div>
  );
}
