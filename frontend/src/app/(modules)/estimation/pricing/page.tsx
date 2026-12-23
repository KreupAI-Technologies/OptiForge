'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  TrendingUp,
  Package,
  Calendar,
  Percent,
  Download,
  ChevronLeft,
  ChevronRight,
  Tag,
  Activity,
} from 'lucide-react';
import { estimationPriceListService } from '@/services/estimation-price-list.service';
import { exportReport } from '@/lib/report-export';

const COMPANY_ID = 'company-001';

interface PriceList {
  id: string;
  priceListName: string;
  description: string;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string;
  status: 'active' | 'inactive' | 'draft' | 'expired';
  totalItems: number;
  priceType: 'standard' | 'promotional' | 'bulk' | 'custom';
  customerSegment: string;
  lastUpdated: string;
  updatedBy: string;
  averageMargin: number;
}

const statusColors = {
  active: 'bg-green-100 text-green-700',
  inactive: 'bg-gray-100 text-gray-700',
  draft: 'bg-yellow-100 text-yellow-700',
  expired: 'bg-red-100 text-red-700',
};

const statusLabels = {
  active: 'Active',
  inactive: 'Inactive',
  draft: 'Draft',
  expired: 'Expired',
};

const priceTypeColors = {
  standard: 'bg-blue-100 text-blue-700',
  promotional: 'bg-purple-100 text-purple-700',
  bulk: 'bg-orange-100 text-orange-700',
  custom: 'bg-pink-100 text-pink-700',
};

const priceTypeLabels = {
  standard: 'Standard',
  promotional: 'Promotional',
  bulk: 'Bulk Order',
  custom: 'Custom',
};

export default function PricingPage() {
  const router = useRouter();
  const [priceLists, setPriceLists] = useState<PriceList[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priceTypeFilter, setPriceTypeFilter] = useState<string>('all');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await estimationPriceListService.findAll(COMPANY_ID);
        const mapped: PriceList[] = raw.map((r) => ({
          id: r.id,
          priceListName: r.priceListName,
          description: r.description ?? '',
          currency: r.currency,
          effectiveFrom: r.effectiveFrom ?? '',
          effectiveTo: r.effectiveTo ?? '',
          status: r.status,
          totalItems: Number(r.totalItems ?? 0),
          priceType: r.priceType,
          customerSegment: r.customerSegment ?? '',
          lastUpdated: r.lastUpdated ?? (r.updatedAt ? r.updatedAt.slice(0, 10) : ''),
          updatedBy: r.updatedBy ?? '',
          averageMargin: Number(r.averageMargin ?? 0),
        }));
        if (!cancelled) setPriceLists(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load price lists');
          setPriceLists([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPriceLists = priceLists.filter((pl) => {
    const matchesSearch =
      (pl.priceListName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (pl.description ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (pl.customerSegment ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || pl.status === statusFilter;
    const matchesPriceType = priceTypeFilter === 'all' || pl.priceType === priceTypeFilter;
    return matchesSearch && matchesStatus && matchesPriceType;
  });


  const stats = {
    totalPriceLists: priceLists.length,
    activePriceLists: priceLists.filter((pl) => pl.status === 'active').length,
    totalProducts: priceLists.reduce((sum, pl) => sum + (Number(pl.totalItems) || 0), 0),
    averageMargin: priceLists.length
      ? priceLists.reduce((sum, pl) => sum + (Number(pl.averageMargin) || 0), 0) / (priceLists.length || 1)
      : 0,
  };

  const [actionError, setActionError] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this price list?')) return;
    setActionError(null);
    try {
      await estimationPriceListService.delete(COMPANY_ID, id);
      setPriceLists((rows) => rows.filter((pl) => pl.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete the price list');
    }
  };

  const getMarginColor = (margin: number) => {
    if (margin >= 20) return 'text-green-600';
    if (margin >= 15) return 'text-blue-600';
    return 'text-orange-600';
  };

  return (
    <div className="p-3">
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Price Lists</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalPriceLists}</p>
              </div>
              <Tag className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Lists</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activePriceLists}</p>
              </div>
              <Activity className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Products</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalProducts}</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Margin</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{Number(stats.averageMargin ?? 0).toFixed(1)}%</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/estimation/pricing/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>New Price List</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, description, or customer segment..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={priceTypeFilter}
          onChange={(e) => setPriceTypeFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Price Types</option>
          <option value="standard">Standard</option>
          <option value="promotional">Promotional</option>
          <option value="bulk">Bulk Order</option>
          <option value="custom">Custom</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="inactive">Inactive</option>
          <option value="expired">Expired</option>
        </select>
        <Button variant="outline" onClick={() => exportReport('Price Lists', filteredPriceLists)}>
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {isLoading && (
          <div className="px-3 py-3 text-sm text-gray-500">Loading price lists...</div>
        )}
        {actionError && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
        )}
        {loadError && !isLoading && (
          <div className="px-3 py-3 text-sm text-red-600">{loadError}</div>
        )}
        {!isLoading && !loadError && priceLists.length === 0 && (
          <div className="px-3 py-3 text-sm text-gray-500">No price lists found.</div>
        )}
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Price List</th>
                <th>Type</th>
                <th>Segment</th>
                <th>Products</th>
                <th>Effective Period</th>
                <th>Margin</th>
                <th>Status</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPriceLists.map((pl) => {
                const isExpired = new Date(pl.effectiveTo) < new Date();

                return (
                  <tr key={pl.id}>
                    <td>
                      <div className="flex items-start space-x-3">
                        <div>
                          <div className="font-semibold text-gray-900">{pl.priceListName}</div>
                          <div className="text-gray-500">{pl.id}</div>
                          <div className="text-xs text-gray-400 mt-0.5">{pl.description}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${priceTypeColors[pl.priceType]}`}>
                        {priceTypeLabels[pl.priceType]}
                      </span>
                    </td>
                    <td>
                      <div className="font-medium text-gray-900">{pl.customerSegment}</div>
                      <div className="text-gray-500">{pl.currency}</div>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <Package className="h-4 w-4 text-gray-400" />
                        <span className="font-semibold text-gray-900">{pl.totalItems}</span>
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <div className="flex items-center text-xs text-gray-600">
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>From: {pl.effectiveFrom}</span>
                        </div>
                        <div className={`flex items-center text-xs ${isExpired ? 'text-red-600 font-semibold' : 'text-blue-600'}`}>
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>To: {pl.effectiveTo}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <Percent className={`h-4 w-4 ${getMarginColor(pl.averageMargin)}`} />
                        <span className={`text-base font-semibold ${getMarginColor(pl.averageMargin)}`}>
                          {Number(pl.averageMargin ?? 0).toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[pl.status]}`}>
                        {statusLabels[pl.status]}
                      </span>
                    </td>
                    <td>
                      <div className="text-gray-900">{pl.lastUpdated}</div>
                      <div className="text-xs text-gray-500">By {pl.updatedBy}</div>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/estimation/pricing/view/${pl.id}`)}
                        >
                          <Eye />
                          <span>View</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/estimation/pricing/edit/${pl.id}`)}
                        >
                          <Edit />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(pl.id)}
                          className="text-red-700"
                        >
                          <Trash2 />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
