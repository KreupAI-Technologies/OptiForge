'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Trash2, ClipboardList, Calendar, User, Package, DollarSign, CheckCircle, Clock, Download, ChevronLeft, ChevronRight, FileText, Hash, AlertCircle } from 'lucide-react';
import { estimationBOQService } from '@/services/estimation-boq.service';
import { exportReport } from '@/lib/report-export';

interface BOQ {
  id: string;
  boqNumber: string;
  projectName: string;
  customerName: string;
  customerId: string;
  createdDate: string;
  revisionNumber: number;
  status: 'draft' | 'under_review' | 'approved' | 'rejected' | 'in_costing' | 'completed';
  totalItems: number;
  totalQuantity: number;
  estimatedValue: number;
  assignedTo: string;
  linkedEstimation: string | null;
  description: string;
}

// Map the backend BOQStatus (PascalCase) to this page's lowercase status enum.
const STATUS_MAP: Record<string, BOQ['status']> = {
  Draft: 'draft',
  'Under Review': 'under_review',
  Approved: 'approved',
  Rejected: 'rejected',
  'In Costing': 'in_costing',
  Completed: 'completed',
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  under_review: 'bg-blue-100 text-blue-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  in_costing: 'bg-yellow-100 text-yellow-700',
  completed: 'bg-purple-100 text-purple-700',
};

const statusLabels = {
  draft: 'Draft',
  under_review: 'Under Review',
  approved: 'Approved',
  rejected: 'Rejected',
  in_costing: 'In Costing',
  completed: 'Completed',
};

export default function BOQPage() {
  const router = useRouter();
  const [boqs, setBOQs] = useState<BOQ[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend returns its own BOQ ORM shape (boqNumber/projectName/
        // clientName/estimatedValue/status PascalCase); map it to this
        // page's BOQ model defensively.
        const raw = (await estimationBOQService.findAll()) as any[];
        const mapped: BOQ[] = (raw ?? []).map((b) => ({
          id: String(b.id ?? b.boqNumber ?? ''),
          boqNumber: b.boqNumber ?? b.boq_number ?? '',
          projectName: b.projectName ?? b.project_name ?? '',
          customerName: b.clientName ?? b.customerName ?? b.client_name ?? '',
          customerId: String(b.customerId ?? b.clientId ?? b.customer_id ?? ''),
          createdDate: (b.createdAt ?? b.created_at ?? '').toString().split('T')[0] ?? '',
          revisionNumber: Number(b.revisionNumber ?? b.revision ?? 1),
          status: STATUS_MAP[b.status] ?? 'draft',
          totalItems: Number(b.totalItems ?? b.itemCount ?? 0),
          totalQuantity: Number(b.totalQuantity ?? 0),
          estimatedValue: Number(b.estimatedValue ?? 0),
          assignedTo: b.assignedTo ?? b.assigned_to ?? '',
          linkedEstimation: b.linkedEstimation ?? b.costEstimateId ?? null,
          description: b.description ?? b.notes ?? '',
        }));
        if (!cancelled) setBOQs(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load BOQs');
          setBOQs([]);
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

  const filteredBOQs = boqs.filter((boq) => {
    const matchesSearch =
      (boq.boqNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (boq.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (boq.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || boq.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const stats = {
    totalBOQs: boqs.length,
    approved: boqs.filter((b) => b.status === 'approved').length,
    underReview: boqs.filter((b) => b.status === 'under_review').length,
    totalValue: boqs.reduce((sum, b) => sum + (Number(b.estimatedValue) || 0), 0),
  };

  const [actionError, setActionError] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this BOQ?')) return;
    setActionError(null);
    try {
      await estimationBOQService.delete(id);
      setBOQs((rows) => rows.filter((b) => b.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete the BOQ');
    }
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading BOQs…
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
      {!isLoading && !loadError && boqs.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No BOQs found.
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total BOQs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalBOQs}</p>
              </div>
              <ClipboardList className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Approved</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Under Review</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.underReview}</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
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
          onClick={() => router.push('/estimation/boq/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create BOQ</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by BOQ number, project, or customer..."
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
          <option value="under_review">Under Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="in_costing">In Costing</option>
          <option value="completed">Completed</option>
        </select>
        <Button variant="outline" onClick={() => exportReport('Bills of Quantities', filteredBOQs)}>
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>BOQ Details</th>
                <th>Project</th>
                <th>Customer</th>
                <th>Items/Qty</th>
                <th>Est. Value</th>
                <th>Assigned To</th>
                <th>Status</th>
                <th>Estimation</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBOQs.map((boq) => (
                <tr key={boq.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">{boq.boqNumber}</div>
                        <div className="text-xs text-gray-500 flex items-center space-x-2">
                          <span>Rev. {boq.revisionNumber}</span>
                          <span>•</span>
                          <span>{boq.createdDate}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900 max-w-xs">{boq.projectName}</div>
                    <div className="text-xs text-gray-500 mt-1">{boq.description}</div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{boq.customerName}</div>
                    <div className="text-gray-500">{boq.customerId}</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1 mb-1">
                      <Hash className="h-4 w-4 text-blue-500" />
                      <span className="font-semibold text-gray-900">{boq.totalItems} items</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <Package className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-600">{boq.totalQuantity} units</span>
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">${(boq.estimatedValue ?? 0).toLocaleString()}</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-900">{boq.assignedTo}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[boq.status]}`}>
                      {statusLabels[boq.status]}
                    </span>
                  </td>
                  <td>
                    {boq.linkedEstimation ? (
                      <div className="flex items-center space-x-1">
                        <FileText className="h-4 w-4 text-green-500" />
                        <span className="font-medium text-green-600">{boq.linkedEstimation}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">Not linked</span>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/estimation/boq/view/${boq.id}`)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/estimation/boq/edit/${boq.id}`)}
                      >
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(boq.id)}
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
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
