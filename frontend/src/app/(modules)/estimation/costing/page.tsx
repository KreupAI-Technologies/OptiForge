'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Trash2, FileText, Calendar, DollarSign, User, TrendingUp, Download, Filter, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import { costEstimateService } from '@/services/estimation-cost-estimate.service';
import { exportReport } from '@/lib/report-export';

interface CostEstimation {
  id: string;
  projectName: string;
  customerName: string;
  boqReference: string;
  estimationDate: string;
  deliveryDate: string;
  totalCost: number;
  margin: number;
  finalPrice: number;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'expired';
  createdBy: string;
  currency: string;
}

// Default company scope; the backend cost-estimate endpoints are company-scoped.
const COMPANY_ID = 'company-001';

// Map the backend CostEstimateStatus to this page's lowercase status enum.
const STATUS_MAP: Record<string, CostEstimation['status']> = {
  Draft: 'draft',
  'Pending Approval': 'pending_approval',
  Approved: 'approved',
  Rejected: 'rejected',
  'Converted to Order': 'approved',
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  pending_approval: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  expired: 'bg-orange-100 text-orange-700',
};

const statusLabels = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  expired: 'Expired',
};

export default function CostingPage() {
  const router = useRouter();
  const [estimations, setEstimations] = useState<CostEstimation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend returns the CostEstimate ORM shape (estimateNumber/title/
        // customerName/totalCost/status PascalCase); map defensively to this
        // page's CostEstimation model.
        const raw = (await costEstimateService.findAll(COMPANY_ID)) as any[];
        const mapped: CostEstimation[] = (raw ?? []).map((e) => {
          const totalCost = Number(e.totalCost ?? e.directCost ?? 0);
          const finalPrice = Number(e.finalPrice ?? e.totalPrice ?? totalCost);
          return {
            id: String(e.id ?? e.estimateNumber ?? ''),
            projectName: e.title ?? e.projectName ?? e.estimateNumber ?? '',
            customerName: e.customerName ?? e.customer_name ?? '',
            boqReference: e.boqId ?? e.boqReference ?? e.boq_id ?? '',
            estimationDate: (e.estimateDate ?? e.createdAt ?? '').toString().split('T')[0] ?? '',
            deliveryDate: (e.validUntil ?? '').toString().split('T')[0] ?? '',
            totalCost,
            margin: Number(e.margin ?? Math.max(finalPrice - totalCost, 0)),
            finalPrice,
            status: STATUS_MAP[e.status] ?? 'draft',
            createdBy: e.submittedBy ?? e.createdBy ?? '',
            currency: e.currency ?? 'USD',
          };
        });
        if (!cancelled) setEstimations(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load cost estimates');
          setEstimations([]);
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
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredEstimations = estimations.filter((est) => {
    const matchesSearch =
      (est.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (est.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (est.boqReference ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (est.id ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || est.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const stats = {
    total: estimations.length,
    approved: estimations.filter((e) => e.status === 'approved').length,
    pending: estimations.filter((e) => e.status === 'pending_approval').length,
    totalValue: estimations.reduce((sum, e) => sum + (Number(e.finalPrice) || 0), 0),
  };

  const [actionError, setActionError] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this estimation?')) return;
    setActionError(null);
    try {
      await costEstimateService.delete(COMPANY_ID, id);
      setEstimations((rows) => rows.filter((e) => e.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete the estimation');
    }
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading cost estimates…
        </div>
      )}
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && estimations.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No cost estimates found.
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Estimations</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
              </div>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Approved</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
              </div>
              <Calendar className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Value</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  ${((Number(stats.totalValue) || 0) / 1000).toFixed(0)}K
                </p>
              </div>
              <DollarSign className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/estimation/costing/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>New Estimation</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search estimations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="expired">Expired</option>
        </select>
        <Button variant="outline" onClick={() => exportReport('Cost Estimates', filteredEstimations)}>
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <DataGrid search={false} emptyText={null}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Project</th>
              <th>Customer</th>
              <th>BOQ Ref</th>
              <th>Date</th>
              <th>Final Price</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredEstimations.map((est) => (
              <tr key={est.id}>
                <td className="font-medium text-gray-900">{est.id}</td>
                <td>
                  <div className="font-medium text-gray-900">{est.projectName}</div>
                  <div className="text-gray-500">By {est.createdBy}</div>
                </td>
                <td>{est.customerName}</td>
                <td className="text-gray-600">{est.boqReference}</td>
                <td>{est.estimationDate}</td>
                <td>
                  <div className="font-semibold text-gray-900">${(est.finalPrice ?? 0).toLocaleString()}</div>
                  <div className="text-xs text-gray-500">Margin: ${(est.margin ?? 0).toLocaleString()}</div>
                </td>
                <td>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[est.status]}`}>
                    {statusLabels[est.status]}
                  </span>
                </td>
                <td>
                  <div className="flex items-center space-x-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/estimation/costing/view/${est.id}`)}
                    >
                      <Eye />
                      <span>View</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/estimation/costing/edit/${est.id}`)}
                    >
                      <Edit />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(est.id)}
                      className="text-red-700"
                    >
                      <Trash2 />
                      <span>Delete</span>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>

        {/* Pagination */}
      </div>
    </div>
  );
}
