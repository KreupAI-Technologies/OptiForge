'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { costEstimateService } from '@/services/estimation-cost-estimate.service';
import { ArrowLeft, Edit, FileText, TrendingUp, CheckCircle, Activity, Package, Clock } from 'lucide-react';
import { costLines, costingEvents, type CostingEvent } from '@/components/estimation/costing-view';
import { costFigures, fromLines, type CostFormItem } from '@/lib/costing-form';
import { compactMoney, companyCurrency, currencySign } from '@/lib/currency';

type CostItem = CostFormItem;

interface Costing {
  id: string;
  costingNumber: string;
  boqNumber: string;
  projectName: string;
  clientName: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'converted_to_order';
  totalMaterialCost: number;
  totalLaborCost: number;
  totalOverheadCost: number;
  manufacturingOverheadPercent: number;
  administrativeOverheadPercent: number;
  profitMarginPercent: number;
  totalCost: number;
  finalPrice: number;
  marginAmount: number;
  currency: string;
  createdBy: string;
  createdDate: string;
  approvedBy: string | null;
  approvedDate: string | null;
}

const getCostingStages = (costing: Costing, submittedDate: string | null) => {
  return [
    { id: 'draft', name: 'Draft', status: 'completed', date: costing.createdDate, icon: FileText, color: 'gray' },
    { id: 'pending_approval', name: 'Pending Approval', status: submittedDate ? 'completed' : costing.status === 'draft' ? 'pending' : 'current', date: submittedDate || undefined, icon: Clock, color: 'yellow' },
    { id: 'approved', name: 'Approved', status: costing.status === 'approved' || costing.status === 'converted_to_order' ? 'current' : 'pending', date: costing.approvedDate || undefined, icon: CheckCircle, color: 'green' },
    { id: 'converted_to_order', name: 'Converted to Order', status: costing.status === 'converted_to_order' ? 'completed' : 'pending', icon: TrendingUp, color: 'emerald' },
  ];
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  pending_approval: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  converted_to_order: 'bg-emerald-100 text-emerald-700',
};

export default function ViewCostingPage() {
  // The document decides the sign; a new one follows the company.
  const [docCurrency, setDocCurrency] = useState<string>();
  const router = useRouter();
  const params = useParams();
  const costingId = params.id as string;

  const [costing, setCosting] = useState<Costing | null>(null);
  const [costItems, setCostItems] = useState<CostItem[]>([]);
  const [events, setEvents] = useState<CostingEvent[]>([]);
  const [submittedDate, setSubmittedDate] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await costEstimateService.findOne('default', costingId)) as any;
        setDocCurrency((raw as { currency?: string } | null)?.currency);
        if (!cancelled && raw) {
          setCosting({
            id: raw.id ?? costingId,
            costingNumber: raw.estimateNumber ?? '',
            boqNumber: raw.boq?.boqNumber ?? '',
            projectName: raw.title ?? '',
            clientName: raw.customerName ?? '',
            status: (String(raw.status ?? '').toLowerCase().replace(/\s+/g, '_') as Costing['status']) || 'draft',
            totalMaterialCost: raw.materialCost != null ? Number(raw.materialCost) : 0,
            totalLaborCost: raw.laborCost != null ? Number(raw.laborCost) : 0,
            totalOverheadCost: raw.overheadCost != null ? Number(raw.overheadCost) : 0,
            manufacturingOverheadPercent: raw.manufacturingOverheadPercent != null ? Number(raw.manufacturingOverheadPercent) : 0,
            administrativeOverheadPercent: raw.administrativeOverheadPercent != null ? Number(raw.administrativeOverheadPercent) : 0,
            profitMarginPercent: Number(raw.contingencyPercentage) || 0,
            // The stored total includes the margin.
            totalCost: (Number(raw.totalCost) || 0) - (Number(raw.contingency) || 0),
            finalPrice: Number(raw.totalCost) || 0,
            marginAmount: Number(raw.contingency) || 0,
            currency: raw.currency ?? companyCurrency(),
            createdBy: raw.createdBy ?? raw.submittedBy ?? '',
            createdDate: raw.createdAt ? String(raw.createdAt).slice(0, 10) : '',
            approvedBy: raw.approvedBy ?? null,
            approvedDate: raw.approvedAt ? String(raw.approvedAt).slice(0, 10) : null,
          });
          const lines = fromLines(await costEstimateService.findItems(costingId).catch(() => []));
          if (cancelled) return;
          setCostItems(lines.length ? lines : costLines(raw));
          setEvents(costingEvents(raw));
          setSubmittedDate(raw.submittedAt ? String(raw.submittedAt).slice(0, 10) : null);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load costing');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [costingId]);

  const [activeTab, setActiveTab] = useState<'overview' | 'breakdown' | 'activity'>('overview');

  const tabs = [
    { id: 'overview', name: 'Overview', icon: FileText },
    { id: 'breakdown', name: 'Cost Breakdown', icon: Package },
    { id: 'activity', name: 'Activity Timeline', icon: Activity },
  ];

  const categoryTotals = costFigures(costItems, { manufacturing: 0, administrative: 0, margin: 0 });

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading costing...
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {!isLoading && !costing ? (
        <div className="p-3 text-gray-500">Costing not found.</div>
      ) : !costing ? null : (
      <>
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/estimation/costing')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Costing List</span>
        </button>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {/* Header Info */}
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-start space-x-3">
              <div>
                <h1 className="text-xl font-semibold text-gray-900">{costing.costingNumber}</h1>
                <p className="text-base text-gray-600 mt-1">{costing.projectName}</p>
                <div className="flex items-center space-x-3 mt-2">
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[costing.status]}`}>
                    {(costing.status ?? '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </span>
                  <span className="text-sm text-gray-500">Linked BOQ: {costing.boqNumber}</span>
                  <span className="text-sm text-gray-500">Created by: {costing.createdBy}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Button
                onClick={() => router.push(`/estimation/costing/edit/${costingId}`)}
              >
                <Edit />
                <span>Edit</span>
              </Button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Total Cost</p>
              <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(costing.totalCost) || 0, costing.currency)}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Final Price</p>
              <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(costing.finalPrice) || 0, costing.currency)}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Margin %</p>
              <p className="text-xl font-semibold text-gray-900">{costing.profitMarginPercent}%</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-orange-600 mb-1">Approval Status</p>
              <p className="text-base font-semibold text-orange-900">{costing.status === 'approved' ? 'Approved' : 'Pending'}</p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Costing Progress</h3>
            <div className="relative">
              <div className="flex items-center justify-between">
                {getCostingStages(costing, submittedDate).map((stage, index) => {
                  const StageIcon = stage.icon;
                  const isLast = index === getCostingStages(costing, submittedDate).length - 1;

                  return (
                    <div key={stage.id} className="flex items-center flex-1">
                      <div className="flex flex-col items-center relative z-10">
                        <div className={`h-12 w-12 rounded-full flex items-center justify-center border-2 ${
                          stage.status === 'completed'
                            ? 'bg-green-500 border-green-600'
                            : stage.status === 'current'
                            ? 'bg-blue-500 border-blue-600 ring-4 ring-blue-200'
                            : 'bg-gray-200 border-gray-300'
                        }`}>
                          <StageIcon className={`h-6 w-6 ${
                            stage.status === 'completed' || stage.status === 'current'
                              ? 'text-white'
                              : 'text-gray-400'
                          }`} />
                        </div>

                        <div className="mt-2 text-center">
                          <p className={`text-xs font-semibold ${
                            stage.status === 'current' ? 'text-blue-900' : 'text-gray-700'
                          }`}>
                            {stage.name}
                          </p>
                          {stage.date && (
                            <p className="text-xs text-gray-500 mt-0.5">{stage.date}</p>
                          )}
                        </div>
                      </div>

                      {!isLast && (
                        <div className={`flex-1 h-1 mx-2 rounded ${
                          stage.status === 'completed' ? 'bg-green-500' : 'bg-gray-300'
                        }`}></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-2">
        <div className="border-b border-gray-200 bg-white rounded-t-lg">
          <nav className="flex space-x-3 px-3">
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <TabIcon className="h-4 w-4" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {/* Project Information */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Project Information
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Project Name</p>
                  <p className="text-sm font-semibold text-gray-900">{costing.projectName}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Client</p>
                  <p className="text-sm font-semibold text-gray-900">{costing.clientName}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Linked BOQ</p>
                  <p className="text-sm text-blue-600 font-semibold">{costing.boqNumber}</p>
                </div>
              </div>
            </div>

            {/* Cost Summary */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Cost Summary
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Material Cost</p>
                  <p className="text-sm font-semibold text-gray-900">{currencySign(costing.currency)}{(costing.totalMaterialCost ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Labor Cost</p>
                  <p className="text-sm font-semibold text-gray-900">{currencySign(costing.currency)}{(costing.totalLaborCost ?? 0).toLocaleString()}</p>
                </div>
                {categoryTotals.equipment > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Equipment Cost</p>
                    <p className="text-sm font-semibold text-gray-900">{currencySign(costing.currency)}{categoryTotals.equipment.toLocaleString()}</p>
                  </div>
                )}
                {categoryTotals.subcontractor > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Subcontractor Cost</p>
                    <p className="text-sm font-semibold text-gray-900">{currencySign(costing.currency)}{categoryTotals.subcontractor.toLocaleString()}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Overhead Cost</p>
                  <p className="text-sm font-semibold text-gray-900">{currencySign(costing.currency)}{(costing.totalOverheadCost ?? 0).toLocaleString()}</p>
                </div>
                <div className="pt-3 border-t border-gray-300">
                  <p className="text-xs font-medium text-gray-500 mb-1">Total Cost</p>
                  <p className="text-xl font-semibold text-gray-900">{currencySign(costing.currency)}{(costing.totalCost ?? 0).toLocaleString()}</p>
                </div>
              </div>
            </div>

            {/* Margin & Pricing */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Margin & Overheads
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Manufacturing Overhead</p>
                  <p className="text-sm font-semibold text-gray-900">{costing.manufacturingOverheadPercent}%</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Administrative Overhead</p>
                  <p className="text-sm font-semibold text-gray-900">{costing.administrativeOverheadPercent}%</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Profit Margin</p>
                  <p className="text-sm font-semibold text-green-600">{costing.profitMarginPercent}%</p>
                </div>
                <div className="pt-3 border-t border-gray-300">
                  <p className="text-xs font-medium text-gray-500 mb-1">Margin Amount</p>
                  <p className="text-base font-semibold text-green-900">{currencySign(costing.currency)}{(costing.marginAmount ?? 0).toLocaleString()}</p>
                </div>
              </div>
            </div>

            {/* Key Dates */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Key Dates
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Created Date</p>
                  <p className="text-sm font-semibold text-gray-900">{costing.createdDate}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Created By</p>
                  <p className="text-sm text-gray-900">{costing.createdBy}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Approved Date</p>
                  <p className="text-sm font-semibold text-gray-900">{costing.approvedDate || 'Pending'}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Approved By</p>
                  <p className="text-sm text-gray-900">{costing.approvedBy || 'Pending'}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Cost Breakdown Tab */}
        {activeTab === 'breakdown' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Cost Category Breakdown</h3>
            </div>

            {/* Category Summary */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs font-medium text-gray-600 mb-1">Materials</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(categoryTotals.materials ?? 0).toLocaleString()}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs font-medium text-gray-600 mb-1">Labor</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(categoryTotals.labor ?? 0).toLocaleString()}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs font-medium text-gray-600 mb-1">Equipment</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(categoryTotals.equipment ?? 0).toLocaleString()}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs font-medium text-gray-600 mb-1">Overhead</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(categoryTotals.overhead ?? 0).toLocaleString()}</p>
              </div>
              {categoryTotals.subcontractor > 0 && (
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <p className="text-xs font-medium text-gray-600 mb-1">Subcontractor</p>
                  <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{categoryTotals.subcontractor.toLocaleString()}</p>
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Category</th>
                    <th>Unit</th>
                    <th className="text-right">Quantity</th>
                    <th className="text-right">Unit Cost</th>
                    <th className="text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {costItems.map((item) => (
                    <tr key={item.id}>
                      <td className="font-medium text-gray-900">{item.description}</td>
                      <td>
                        <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium capitalize">
                          {item.category}
                        </span>
                      </td>
                      <td className="text-gray-900">{item.unit}</td>
                      <td className="text-right font-semibold text-gray-900">{(item.quantity ?? 0).toLocaleString()}</td>
                      <td className="text-right text-gray-900">{currencySign(costing?.currency)}{(item.unitCost ?? 0).toLocaleString()}</td>
                      <td className="text-right font-semibold text-gray-900">{currencySign(costing?.currency)}{(item.totalCost ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>
        )}

        {/* Activity Timeline Tab */}
        {activeTab === 'activity' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Activity Timeline</h3>
            </div>

            <div className="space-y-2">
              {events.length === 0 && (
                <p className="text-sm text-gray-500">No activity recorded.</p>
              )}
              {events.map((ev, index) => (
                <div key={`${ev.title}-${index}`} className="flex items-start space-x-3">
                  <div className="flex-shrink-0 text-gray-400">
                    <Activity className="h-4 w-4" />
                  </div>
                  <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <h4 className="text-sm font-semibold text-gray-900">{ev.title}</h4>
                    <p className="text-sm text-gray-500 mt-1">
                      {ev.by ? `by ${ev.by} • ` : ''}{dateTimeText(ev.at, 'en-IN')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}
