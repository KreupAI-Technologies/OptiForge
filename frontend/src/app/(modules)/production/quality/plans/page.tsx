'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Plus, Filter, CheckCircle, FileText, Calendar, TrendingUp, AlertCircle, Edit } from 'lucide-react';
import { CreateQualityPlanModal, EditQualityPlanModal, ApproveQualityPlanModal } from '@/components/quality/QualityPlanModals';
import { ExportQualityPlansModal } from '@/components/quality/QualityExportModals';
import { exportToCsv } from '@/lib/export';
import { ListSelect } from '@/components/ui/ListSelect';

interface QualityPlan {
  id: string;
  planNumber: string;
  planName: string;
  productCode: string;
  productName: string;
  category: string;
  version: string;
  status: 'active' | 'draft' | 'archived' | 'under-review';
  createdBy: string;
  createdDate: string;
  lastUpdated: string;
  approvedBy: string | null;
  approvalDate: string | null;
  inspectionPoints: InspectionPoint[];
  acceptanceCriteria: string[];
  testingFrequency: string;
  samplingSize: number;
  qualityStandard: string;
}

interface InspectionPoint {
  id: string;
  stage: string;
  parameter: string;
  specification: string;
  measuringTool: string;
  tolerance: string;
  critical: boolean;
}

export default function QualityPlansPage() {
  const router = useRouter();
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  // Modal state hooks
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedPlanForModal, setSelectedPlanForModal] = useState<QualityPlan | null>(null);

  const [qualityPlans, setQualityPlans] = useState<QualityPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadPlans = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = (await ProductionOrphanService.getQualityPlans()) as any;
      const raw = Array.isArray(res) ? res : (res?.data ?? []);
      const mapped = (Array.isArray(raw) ? raw : []).map((d: any, i: number) => ({
        ...d,
        id: String(d?.id ?? d?.planNumber ?? i),
        // Points and criteria also exist in a shorter form ({ point, stage, method }, { characteristic, spec }).
        inspectionPoints: (Array.isArray(d?.inspectionPoints) ? d.inspectionPoints : []).map((p: any, n: number) => ({
          ...p,
          id: String(p?.id ?? n + 1),
          parameter: p?.parameter ?? p?.point ?? '',
          measuringTool: p?.measuringTool ?? p?.method ?? '',
        })),
        acceptanceCriteria: (Array.isArray(d?.acceptanceCriteria) ? d.acceptanceCriteria : []).map((c: any) =>
          typeof c === 'string' ? c : [c?.characteristic, c?.spec].filter(Boolean).join(': '),
        ),
      })) as unknown as QualityPlan[];
      setQualityPlans(mapped);
    } catch (err: any) {
      setLoadError(err?.message ?? 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const filteredPlans = qualityPlans.filter(plan => {
    const categoryMatch = filterCategory === 'all' || plan.category === filterCategory;
    const statusMatch = filterStatus === 'all' || plan.status === filterStatus;
    return categoryMatch && statusMatch;
  });

  const totalPlans = qualityPlans.length;
  const activePlans = qualityPlans.filter(p => p.status === 'active').length;
  const draftPlans = qualityPlans.filter(p => p.status === 'draft').length;
  const underReviewPlans = qualityPlans.filter(p => p.status === 'under-review').length;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-700 bg-green-100';
      case 'draft': return 'text-gray-700 bg-gray-100';
      case 'archived': return 'text-orange-700 bg-orange-100';
      case 'under-review': return 'text-blue-700 bg-blue-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  // Handler functions
  const handleCreate = () => {
    setIsCreateOpen(true);
  };

  const handleEdit = (plan: QualityPlan) => {
    setSelectedPlanForModal(plan);
    setIsEditOpen(true);
  };

  const handleApprove = (plan: QualityPlan) => {
    setSelectedPlanForModal(plan);
    setIsApproveOpen(true);
  };

  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handleCreateSubmit = async (data: any, saveType: 'draft' | 'review') => {
    try {
      const status = saveType === 'review' ? 'under-review' : 'draft';
      await ProductionOrphanService.createQualityPlan({ ...data, status });
      await loadPlans();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to create quality plan');
    } finally {
      setIsCreateOpen(false);
    }
  };

  const handleEditSubmit = async (data: any, saveType: 'draft' | 'review' | 'activate') => {
    const id = selectedPlanForModal?.id ?? data?.id;
    try {
      const status = saveType === 'activate' ? 'active' : saveType === 'review' ? 'under-review' : 'draft';
      if (id) await ProductionOrphanService.updateQualityPlan(String(id), { ...data, status });
      await loadPlans();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update quality plan');
    } finally {
      setIsEditOpen(false);
      setSelectedPlanForModal(null);
    }
  };

  const handleApproveSubmit = async (decision: 'approve' | 'reject' | 'request_changes', comments: string, effectiveDate?: string, signature?: string) => {
    const id = selectedPlanForModal?.id;
    try {
      const status = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'under-review';
      if (id) await ProductionOrphanService.updateQualityPlan(String(id), { status, comments, effectiveDate, signature });
      await loadPlans();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to submit quality plan decision');
    } finally {
      setIsApproveOpen(false);
      setSelectedPlanForModal(null);
    }
  };

  const handleExportSubmit = (_data: any) => {
    exportToCsv('quality-plans', filteredPlans as unknown as Record<string, unknown>[]);
  };

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Quality Control Plans</h1>
            <p className="text-sm text-gray-500 mt-1">Manage inspection and quality assurance plans</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={handleCreate}
          >
            <Plus />
            <span>New Plan</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Plans</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalPlans}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <FileText className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Plans</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{activePlans}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Under Review</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{underReviewPlans}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Draft Plans</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{draftPlans}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <ListSelect list="production_plans_category" keepEmpty
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Categories</option>
          </ListSelect>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="under-review">Under Review</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Quality Plans Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden mb-2">
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Plan</th>
                <th>Product</th>
                <th>Category</th>
                <th className="text-center">Version</th>
                <th>Quality Standard</th>
                <th className="text-center">Inspection Points</th>
                <th>Last Updated</th>
                <th className="text-center">Status</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlans.map((plan) => (
                <tr key={plan.id}>
                  <td>
                    <div>
                      <div className="font-medium text-blue-600">{plan.planNumber}</div>
                      <div className="text-gray-500">{plan.planName}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{plan.productCode}</div>
                      <div className="text-gray-500">{plan.productName}</div>
                    </div>
                  </td>
                  <td>
                    <span className="text-gray-700">{plan.category}</span>
                  </td>
                  <td className="text-center">
                    <span className="font-medium text-gray-900">v{plan.version}</span>
                  </td>
                  <td>
                    <span className="text-gray-700">{plan.qualityStandard}</span>
                  </td>
                  <td className="text-center">
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700">
                      {(plan.inspectionPoints ?? []).length} points
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 text-gray-700">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      {plan.lastUpdated}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(plan.status)}`}>
                      {plan.status}
                    </span>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-3">
                      <button
                        onClick={() => setSelectedPlan(plan.id)}
                        className="text-blue-600 hover:text-blue-800 font-medium"
                      >
                        View Details
                      </button>
                      <button
                        onClick={() => handleEdit(plan)}
                        className="text-gray-600 hover:text-gray-800 font-medium flex items-center gap-1"
                      >
                        <Edit className="w-4 h-4" />
                        Edit
                      </button>
                      {plan.status === 'under-review' && (
                        <button
                          onClick={() => handleApprove(plan)}
                          className="text-green-600 hover:text-green-800 font-medium flex items-center gap-1"
                        >
                          <CheckCircle className="w-4 h-4" />
                          Approve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Plan Details Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center p-3 z-50" onClick={() => setSelectedPlan(null)}>
          <div className="bg-white rounded-lg p-3 w-full max-w-5xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const plan = qualityPlans.find(p => p.id === selectedPlan);
              if (!plan) return null;

              return (
                <>
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{plan.planNumber}</h3>
                      <p className="text-gray-600">{plan.planName}</p>
                    </div>
                    <button onClick={() => setSelectedPlan(null)} className="text-gray-400 hover:text-gray-600">
                      <span className="text-xl">&times;</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-sm text-blue-600">Product</p>
                      <p className="text-base font-semibold text-blue-900">{plan.productCode}</p>
                      <p className="text-xs text-gray-600">{plan.productName}</p>
                    </div>
                    <div className="p-3 bg-green-50 rounded-lg">
                      <p className="text-sm text-green-600">Version</p>
                      <p className="text-base font-semibold text-green-900">v{plan.version}</p>
                    </div>
                    <div className="p-3 bg-purple-50 rounded-lg">
                      <p className="text-sm text-purple-600">Inspection Points</p>
                      <p className="text-base font-semibold text-purple-900">{(plan.inspectionPoints ?? []).length}</p>
                    </div>
                    <div className="p-3 bg-orange-50 rounded-lg">
                      <p className="text-sm text-orange-600">Sampling Size</p>
                      <p className="text-base font-semibold text-orange-900">{plan.samplingSize}</p>
                    </div>
                  </div>

                  <div className="mb-2">
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Inspection Points</h4>
                    <div className="overflow-x-auto">
                      <DataGrid>
                        <thead>
                          <tr>
                            <th>Stage</th>
                            <th>Parameter</th>
                            <th>Specification</th>
                            <th>Tool</th>
                            <th>Tolerance</th>
                            <th className="text-center">Critical</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(plan.inspectionPoints ?? []).map((point) => (
                            <tr key={point.id} className={point.critical ? 'bg-red-50' : ''}>
                              <td className="font-medium text-gray-900">{point.stage}</td>
                              <td className="text-gray-700">{point.parameter}</td>
                              <td className="text-gray-700">{point.specification}</td>
                              <td className="text-gray-700">{point.measuringTool}</td>
                              <td className="text-gray-700">{point.tolerance}</td>
                              <td className="text-center">
                                {point.critical ? (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                                    Critical
                                  </span>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </DataGrid>
                    </div>
                  </div>

                  <div className="mb-2">
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Acceptance Criteria</h4>
                    <ul className="list-disc list-inside space-y-1">
                      {(plan.acceptanceCriteria ?? []).map((criteria, idx) => (
                        <li key={idx} className="text-sm text-gray-700">{criteria}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-sm text-gray-500">Testing Frequency</p>
                      <p className="text-sm font-semibold text-gray-900">{plan.testingFrequency}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Quality Standard</p>
                      <p className="text-sm font-semibold text-gray-900">{plan.qualityStandard}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Created By</p>
                      <p className="text-sm font-semibold text-gray-900">{plan.createdBy}</p>
                    </div>
                    {plan.approvedBy && (
                      <div>
                        <p className="text-sm text-gray-500">Approved By</p>
                        <p className="text-sm font-semibold text-gray-900">{plan.approvedBy} on {plan.approvalDate}</p>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Components */}
      <CreateQualityPlanModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSave={handleCreateSubmit}
      />

      <EditQualityPlanModal
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedPlanForModal(null);
        }}
        onSave={handleEditSubmit}
        plan={selectedPlanForModal as any}
      />

      <ApproveQualityPlanModal
        isOpen={isApproveOpen}
        onClose={() => {
          setIsApproveOpen(false);
          setSelectedPlanForModal(null);
        }}
        onApprove={handleApproveSubmit}
        plan={selectedPlanForModal as any}
      />

      <ExportQualityPlansModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
      />
    </div>
  );
}
