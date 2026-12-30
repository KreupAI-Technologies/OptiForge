'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import {
  ArrowLeft,
  Search,
  GitBranch,
  Clock,
  CheckCircle2,
  XCircle,
  Edit2,
  Eye,
  Copy,
  FileText,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Calendar
} from 'lucide-react';
import {
  ViewVersionDetailsModal,
  EditVersionModal,
  CreateVersionModal,
  BOMVersion as ModalBOMVersion
} from '@/components/production/bom/BOMVersionModals';
import { currencySign } from '@/lib/currency';

interface BOMVersion {
  id: string;
  bomCode: string;
  productCode: string;
  productName: string;
  version: string;
  revision: string;
  status: 'current' | 'previous' | 'draft' | 'obsolete';
  totalComponents: number;
  totalCost: number;
  laborCost: number;
  totalMfgCost: number;
  costChange: number;
  costChangePercent: number;
  changeReason: string;
  changedBy: string;
  changeDate: string;
  approvedBy: string;
  approvedDate: string;
  effectiveFrom: string;
  effectiveTo: string;
  notes: string; currency?: string;
  customFields: Record<string, unknown>;
}

const STATUS: Record<string, BOMVersion['status']> = {
  Active: 'current',
  Inactive: 'previous',
  Obsolete: 'obsolete',
};
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');

/** BOM records as versions; the cost change is against the version before it of the same product. */
function toVersions(rows: any[]): BOMVersion[] {
  return rows.map((r) => {
    const before = rows
      .filter((o) => o.itemId === r.itemId && Number(o.version) < Number(r.version))
      .sort((a, b) => Number(b.version) - Number(a.version))[0];
    const total = Number(r.totalCost) || 0;
    const change = before ? total - (Number(before.totalCost) || 0) : 0;
    return {
      id: String(r.id ?? ''),
      bomCode: r.bomCode ?? '',
      productCode: r.itemCode ?? '',
      productName: r.itemName ?? '',
      version: String(r.version ?? ''),
      revision: r.revision ?? '',
      status: STATUS[r.status] ?? 'draft',
      totalComponents: Number(r.componentCount) || 0,
      totalCost: Number(r.materialCost) || 0,
      laborCost: Number(r.operationCost) || 0,
      totalMfgCost: total,
      costChange: change,
      costChangePercent: before && Number(before.totalCost) ? (change / Number(before.totalCost)) * 100 : 0,
      changeReason: r.customFields?.changeReason ?? r.description ?? '',
      changedBy: r.updatedBy ?? r.createdBy ?? '',
      changeDate: day(r.updatedAt),
      approvedBy: r.approvedBy ?? '',
      approvedDate: day(r.approvedAt),
      effectiveFrom: day(r.effectiveFrom),
      effectiveTo: day(r.effectiveTo),
      notes: r.notes ?? '',
      customFields: r.customFields ?? {},
    };
  });
}

export default function BOMVersionsPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterProduct, setFilterProduct] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'current' | 'previous' | 'draft' | 'obsolete'>('all');

  const [versions, setVersions] = useState<BOMVersion[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const raw = (await ProductionOrphanService.getBoms()) as any[];
        const mapped = toVersions(raw || []);
        if (!cancelled) setVersions(mapped);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setVersions([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [refreshKey]);

  const products = ['all', ...Array.from(new Set(versions.map(v => v.productCode)))];

  const filteredVersions = versions.filter(version => {
    const matchesSearch =
      (version.bomCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (version.productCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (version.productName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (version.version ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesProduct = filterProduct === 'all' || version.productCode === filterProduct;
    const matchesStatus = filterStatus === 'all' || version.status === filterStatus;

    return matchesSearch && matchesProduct && matchesStatus;
  });

  // Modal state hooks
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<BOMVersion | null>(null);

  const getStatusBadge = (status: string) => {
    const badges = {
      current: { color: 'bg-green-100 text-green-800', icon: CheckCircle2 },
      previous: { color: 'bg-gray-100 text-gray-800', icon: Clock },
      draft: { color: 'bg-yellow-100 text-yellow-800', icon: FileText },
      obsolete: { color: 'bg-red-100 text-red-800', icon: XCircle }
    };
    return badges[status as keyof typeof badges] || badges.draft;
  };

  const getCostChangeIndicator = (change: number, changePercent: number) => {
    if (change === 0) {
      return <span className="text-gray-500 text-sm">No change</span>;
    }
    const isIncrease = change > 0;
    return (
      <div className={`flex items-center gap-1 ${isIncrease ? 'text-red-600' : 'text-green-600'}`}>
        {isIncrease ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
        <span className="text-sm font-medium">
          {isIncrease ? '+' : ''}{currencySign()}{Math.abs(change).toLocaleString()} ({isIncrease ? '+' : ''}{changePercent.toFixed(1)}%)
        </span>
      </div>
    );
  };

  // Summary stats
  const currentVersions = versions.filter(v => v.status === 'current').length;
  const totalVersions = versions.length;
  const avgVersionsPerProduct = totalVersions / (new Set(versions.map((v) => v.productCode)).size || 1);

  // Convert BOMVersion to ModalBOMVersion format
  const convertToModalVersion = (version: BOMVersion): ModalBOMVersion => ({
    id: version.id,
    versionNumber: version.version,
    revisionNumber: version.revision || '-',
    status: version.status as 'current' | 'previous' | 'obsolete',
    effectiveFrom: version.effectiveFrom,
    effectiveUntil: version.effectiveTo,
    changeReason: version.changeReason,
    changedBy: version.changedBy,
    changedDate: version.changeDate,
    approvedBy: version.approvedBy,
    approvalDate: version.approvedDate,
    totalCost: version.totalMfgCost,
    previousCost: version.costChange ? version.totalMfgCost - version.costChange : undefined,
    componentCount: version.totalComponents,
    notes: version.notes,
    productId: version.productCode,
    productName: version.productName
  });

  // Handler functions
  const handleView = (version: BOMVersion) => {
    setSelectedVersion(version);
    setIsViewOpen(true);
  };

  const handleEdit = (version: BOMVersion) => {
    setSelectedVersion(version);
    setIsEditOpen(true);
  };

  const handleCreateVersion = (version: BOMVersion) => {
    setSelectedVersion(version);
    setIsCreateOpen(true);
  };

  const handleViewClose = () => {
    setIsViewOpen(false);
  };

  const save = async (work: () => Promise<unknown>, fallback: string) => {
    setLoadError(null);
    try {
      await work();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : fallback);
    }
  };

  const handleEditSubmit = async (data: Partial<ModalBOMVersion>) => {
    setIsEditOpen(false);
    const version = selectedVersion;
    if (!version) return;
    const status = { current: 'Active', previous: 'Inactive', obsolete: 'Obsolete' }[data.status ?? 'current'];
    await save(
      () =>
        ProductionOrphanService.updateBom(version.id, {
          ...(data.status !== version.status ? { status } : {}),
          notes: data.notes ?? '',
          ...(data.effectiveFrom ? { effectiveFrom: data.effectiveFrom } : {}),
          ...(data.effectiveUntil ? { effectiveTo: data.effectiveUntil } : {}),
          customFields: { ...version.customFields, changeReason: data.changeReason ?? '' },
        }),
      'The version could not be saved',
    );
  };

  const handleCreateVersionSubmit = async (data: Partial<ModalBOMVersion>) => {
    setIsCreateOpen(false);
    const source = selectedVersion;
    if (!source) return;
    await save(async () => {
      const draft = await ProductionOrphanService.copyBom(source.id, { newVersion: true });
      await ProductionOrphanService.updateBom(draft.id, {
        revision: data.revisionNumber,
        effectiveFrom: data.effectiveFrom,
        customFields: { ...source.customFields, changeReason: data.changeReason },
      });
    }, 'The new version could not be created');
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-6 w-px bg-gray-300" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">BOM Version History</h1>
            <p className="text-sm text-gray-600">Track BOM changes and version evolution</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => router.push('/production/bom/comparison')}
          >
            <GitBranch />
            Compare Versions
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Total Versions</span>
            <GitBranch className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{totalVersions}</div>
          <div className="text-xs text-gray-600 mt-1">All products</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Current Versions</span>
            <CheckCircle2 className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{currentVersions}</div>
          <div className="text-xs text-gray-600 mt-1">Active in production</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Avg Versions</span>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{avgVersionsPerProduct.toFixed(1)}</div>
          <div className="text-xs text-gray-600 mt-1">Per product</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Draft Versions</span>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">
            {versions.filter(v => v.status === 'draft').length}
          </div>
          <div className="text-xs text-gray-600 mt-1">Pending approval</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search versions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterProduct}
            onChange={(e) => setFilterProduct(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {products.map(prod => (
              <option key={prod} value={prod}>{prod === 'all' ? 'All Products' : prod}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="current">Current</option>
            <option value="previous">Previous</option>
            <option value="draft">Draft</option>
            <option value="obsolete">Obsolete</option>
          </select>
        </div>
      </div>

      {/* Versions Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Product
                </th>
                <th>
                  Version
                </th>
                <th>
                  Components
                </th>
                <th>
                  Mfg Cost
                </th>
                <th>
                  Cost Change
                </th>
                <th>
                  Change Reason
                </th>
                <th>
                  Effective Period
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
              {filteredVersions.map((version) => {
                const statusInfo = getStatusBadge(version.status);
                const StatusIcon = statusInfo.icon;
                return (
                  <tr key={version.id}>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{version.productName}</div>
                        <div className="text-xs text-gray-500">{version.productCode}</div>
                      </div>
                    </td>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{version.version}</div>
                        <div className="text-xs text-gray-500">Rev {version.revision}</div>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{version.totalComponents}</div>
                    </td>
                    <td>
                      <div className="font-medium text-gray-900">{currencySign(version.currency)}{(version.totalMfgCost ?? 0).toLocaleString()}</div>
                    </td>
                    <td>
                      {getCostChangeIndicator(version.costChange, version.costChangePercent)}
                    </td>
                    <td>
                      <div className="text-gray-700 max-w-xs">{version.changeReason}</div>
                    </td>
                    <td>
                      {version.effectiveFrom ? (
                        <div>
                          <div className="text-xs text-gray-600 flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {version.effectiveFrom}
                          </div>
                          <div className="text-xs text-gray-500">to {version.effectiveTo}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">Not set</span>
                      )}
                    </td>
                    <td>
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${statusInfo.color}`}>
                        <StatusIcon className="h-3 w-3" />
                        {version.status}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <button
                          className="text-blue-600 hover:text-blue-900"
                          onClick={() => handleView(version)}
                          title="View version details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {version.status === 'current' && (
                          <button
                            className="text-gray-600 hover:text-gray-900"
                            onClick={() => handleEdit(version)}
                            title="Edit version"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          className="text-purple-600 hover:text-purple-900"
                          onClick={() => handleCreateVersion(version)}
                          title="Create new version"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-3 text-sm text-gray-600">
        Showing {filteredVersions.length} of {totalVersions} versions
      </div>

      {/* Modals */}
      <ViewVersionDetailsModal
        isOpen={isViewOpen}
        onClose={handleViewClose}
        version={selectedVersion ? convertToModalVersion(selectedVersion) : null}
        onEdit={(version) => {
          const originalVersion = versions.find(v => v.id === version.id);
          if (originalVersion) handleEdit(originalVersion);
        }}
      />

      <EditVersionModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSave={handleEditSubmit}
        version={selectedVersion ? convertToModalVersion(selectedVersion) : null}
      />

      <CreateVersionModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreate={handleCreateVersionSubmit}
        sourceVersion={selectedVersion ? convertToModalVersion(selectedVersion) : null}
      />
    </div>
  );
}
