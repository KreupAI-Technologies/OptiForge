'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Plus, Calendar, Package, TrendingUp, Factory, Clock, BarChart3 } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { NewPlanModal, ScenarioComparisonModal, type AggregatePlanInput, type PlanRates } from '@/components/production/AggregatePlanningModals';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { compactMoney } from '@/lib/currency';

interface AggregatePlan {
  id: string;
  planNumber: string;
  planName: string;
  planningPeriod: string;
  startDate: string;
  endDate: string;
  status: 'draft' | 'active' | 'approved' | 'archived';
  createdBy: string;
  createdDate: string;
  planningStrategy?: string;
  rates?: PlanRates | null;
  planCost?: number;
  planOvertimeCost?: number;
  months: MonthlyPlan[];
  currency?: string;
}

interface MonthlyPlan {
  month: string;
  forecastedDemand: number;
  productionPlan: number;
  beginningInventory: number;
  endingInventory: number;
  regularTimeCapacity: number;
  regularTimeProduction: number;
  overtimeCapacity: number;
  overtimeProduction: number;
  subcontractingProduction: number;
  requiredWorkers: number;
  hiredWorkers: number;
  laidOffWorkers: number;
  totalCost: number;
  inventoryCost: number;
  productionCost: number;
  hiringCost: number;
  layoffCost: number;
  overtimeCost: number;
  subcontractingCost: number; currency?: string;
}

export default function AggregatePlanningPage() {
  const router = useRouter();
  const [selectedPlan, setSelectedPlan] = useState<string>('');

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isScenarioModalOpen, setIsScenarioModalOpen] = useState(false);
  const [selectedPlanForEdit, setSelectedPlanForEdit] = useState<AggregatePlan | null>(null);

  // Aggregate plans — loaded from API (starts empty; see loadPlans below).
  const [plans, setPlans] = useState<AggregatePlan[]>([]);

  // Defensive mapper: API record to the shape this page shows.
  const mapPlan = (r: any): AggregatePlan => ({
    id: String(r?.id ?? r?._id ?? ''),
    planNumber: r?.planNumber ?? r?.plan_number ?? '',
    planName: r?.name ?? '',
    planningPeriod: r?.description ?? '',
    startDate: r?.startDate ?? r?.start_date ?? '',
    endDate: r?.endDate ?? r?.end_date ?? '',
    status: (r?.status as AggregatePlan['status']) ?? 'draft',
    createdBy: r?.createdBy ?? r?.created_by ?? '',
    createdDate: r?.createdDate ?? r?.created_date ?? (r?.createdAt ? String(r.createdAt).split('T')[0] : ''),
    planningStrategy: r?.planningStrategy ?? '',
    rates: r?.rates ?? null,
    planCost: Number(r?.costs?.totalCost ?? r?.costs?.total) || 0,
    planOvertimeCost: Number(r?.costs?.overtimeCost ?? r?.costs?.overtime) || 0,
    // The plan stores one entry per period; the opening stock is the closing stock of the period before.
    months: Array.isArray(r?.periodData)
      ? r.periodData.map((m: any, i: number) => ({
          month: m?.period ?? '',
          forecastedDemand: Number(m?.demand) || 0,
          productionPlan: Number(m?.production) || 0,
          beginningInventory:
            i > 0
              ? Number(r.periodData[i - 1]?.inventory) || 0
              : (Number(m?.inventory) || 0) - (Number(m?.production) || 0) + (Number(m?.demand) || 0),
          endingInventory: Number(m?.inventory) || 0,
          regularTimeCapacity: Number(m?.regularTimeCapacity) || 0,
          regularTimeProduction: Number(m?.regularTimeProduction) || 0,
          overtimeCapacity: Number(m?.overtimeCapacity) || 0,
          overtimeProduction: Number(m?.overtimeProduction) || 0,
          subcontractingProduction: Number(m?.subcontractingProduction) || 0,
          requiredWorkers: Number(m?.requiredWorkers) || 0,
          hiredWorkers: Number(m?.hiredWorkers) || 0,
          laidOffWorkers: Number(m?.laidOffWorkers) || 0,
          totalCost: Number(m?.totalCost) || 0,
          inventoryCost: Number(m?.inventoryCost) || 0,
          productionCost: Number(m?.productionCost) || 0,
          hiringCost: Number(m?.hiringCost) || 0,
          layoffCost: Number(m?.layoffCost) || 0,
          overtimeCost: Number(m?.overtimeCost) || 0,
          subcontractingCost: Number(m?.subcontractingCost) || 0,
          currency: r?.currency,
        }))
      : [], currency: r?.currency,
  });

  const loadPlans = useCallback(async () => {
    try {
      const res = await ProductionOrphanService.getAggregatePlans();
      const data = Array.isArray(res) ? res : ((res as any)?.data ?? res);
      const mapped = Array.isArray(data) ? data.map(mapPlan) : [];
      setPlans(mapped);
    } catch (err) {
      console.error('Failed to load aggregate plans:', err);
      setPlans([]);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  // Handler functions
  const handleCreatePlan = async (planData: AggregatePlanInput) => {
    try {
      const payload = {
        planNumber: planData.planNumber || '',
        name: planData.planName || '',
        description: planData.planningPeriod || '',
        startDate: planData.startDate || '',
        endDate: planData.endDate || '',
        status: planData.status || 'draft',
        planningStrategy: planData.planningStrategy || 'hybrid',
        periodData: planData.periodData ?? [],
        ...(planData.rates ? { rates: planData.rates } : {}),
      };
      await ProductionOrphanService.createAggregatePlan(payload);
      await loadPlans();
      setIsCreateModalOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to create the plan');
    }
  };

  const handleEditPlan = async (planData: AggregatePlanInput) => {
    if (!selectedPlanForEdit) return;
    try {
      const payload = {
        planNumber: planData.planNumber ?? selectedPlanForEdit.planNumber,
        name: planData.planName ?? selectedPlanForEdit.planName,
        description: planData.planningPeriod ?? selectedPlanForEdit.planningPeriod,
        startDate: planData.startDate ?? selectedPlanForEdit.startDate,
        endDate: planData.endDate ?? selectedPlanForEdit.endDate,
        status: planData.status ?? selectedPlanForEdit.status,
        planningStrategy: planData.planningStrategy ?? selectedPlanForEdit.planningStrategy,
        ...(planData.periodData ? { periodData: planData.periodData } : {}),
        ...(planData.rates ? { rates: planData.rates } : {}),
      };
      await ProductionOrphanService.updateAggregatePlan(selectedPlanForEdit.id, payload);
      await loadPlans();
      setIsEditModalOpen(false);
      setSelectedPlanForEdit(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update the plan');
    }
  };


  // Guard: plans may be empty while the API loads or when the DB has no records.
  const emptyPlan: AggregatePlan = {
    id: '',
    planNumber: '',
    planName: '',
    planningPeriod: '',
    startDate: '',
    endDate: '',
    status: 'draft',
    createdBy: '',
    createdDate: '',
    months: [],
  };
  const currentPlan = plans.find(plan => plan.planNumber === selectedPlan) || plans[0] || emptyPlan;

  /** One row per month of the plan on the screen. */
  const handleExport = () =>
    exportToCsv(
      `aggregate-plan-${currentPlan.planNumber || 'plan'}`,
      currentPlan.months.map((m) => ({ plan: currentPlan.planNumber, ...m })) as unknown as Record<string, unknown>[],
    );
  // Plans made before the split was worked out only have demand, production and stock.
  const hasSplit = currentPlan.months.some((m) => m.regularTimeProduction > 0 || m.totalCost > 0);

  const totalDemand = (currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.forecastedDemand) || 0), 0);
  const totalProduction = (currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.productionPlan) || 0), 0);
  const monthlyCost = (currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.totalCost) || 0), 0);
  const totalCost = currentPlan.planCost || monthlyCost;
  const avgCapacityUtilization = (currentPlan.months ?? []).length > 0
    ? (currentPlan.months ?? []).reduce((sum, m) =>
        sum + (m.regularTimeCapacity > 0 ? (m.regularTimeProduction / m.regularTimeCapacity * 100) : 0), 0) / (currentPlan.months ?? []).length
    : 0;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'text-gray-700 bg-gray-100';
      case 'active': return 'text-blue-700 bg-blue-100';
      case 'approved': return 'text-green-700 bg-green-100';
      case 'archived': return 'text-purple-700 bg-purple-100';
      default: return 'text-gray-700 bg-gray-100';
    }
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
            <h1 className="text-xl font-semibold text-gray-900">Aggregate Planning</h1>
            <p className="text-sm text-gray-500 mt-1">Long-term production capacity and resource planning</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setIsScenarioModalOpen(true)}
          >
            <BarChart3 />
            <span>Compare plans</span>
          </Button>
          <Button
            onClick={() => { setSaveError(null); setIsCreateModalOpen(true); }}
          >
            <Plus />
            <span>New Plan</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
            disabled={!currentPlan.months.length}
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Plan Selector */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div className="flex items-center gap-2 flex-1">
            <Calendar className="w-4 h-4 text-gray-400" />
            <select
              value={selectedPlan}
              onChange={(e) => setSelectedPlan(e.target.value)}
              className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
            >
              {plans.map(plan => (
                <option key={plan.id} value={plan.planNumber}>
                  {plan.planNumber} - {plan.planName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(currentPlan.status)}`}>
              {currentPlan.status}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!currentPlan.id}
              onClick={() => { setSaveError(null); setSelectedPlanForEdit(currentPlan); setIsEditModalOpen(true); }}
            >
              Edit plan
            </Button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
          <div>
            <p className="text-gray-500">Planning Period</p>
            <p className="font-semibold text-gray-900">{currentPlan.planningPeriod}</p>
          </div>
          <div>
            <p className="text-gray-500">Duration</p>
            <p className="font-semibold text-gray-900">{currentPlan.startDate} to {currentPlan.endDate}</p>
          </div>
          <div>
            <p className="text-gray-500">Created By</p>
            <p className="font-semibold text-gray-900">{currentPlan.createdBy}</p>
          </div>
          <div>
            <p className="text-gray-500">Created Date</p>
            <p className="font-semibold text-gray-900">{currentPlan.createdDate}</p>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Demand</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalDemand.toLocaleString()}</p>
              <p className="text-xs text-gray-600 mt-1">units</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Production</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalProduction.toLocaleString()}</p>
              <p className="text-xs text-gray-600 mt-1">units</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Factory className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Cost</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(totalCost, currentPlan.currency)}</p>
              <p className="text-xs text-gray-600 mt-1">{currentPlan.planningPeriod}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Capacity Used</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgCapacityUtilization.toFixed(1)}%</p>
              <p className="text-xs text-gray-600 mt-1">Regular time</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {currentPlan.months.length > 0 && !hasSplit && (
        <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This plan has no costs and staffing yet. Choose Edit plan and fill them in to see regular time, overtime, workers and cost for each month.
        </div>
      )}

      {/* Monthly Production Plan Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden mb-2">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Monthly Production Plan</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Month</th>
                <th className="text-right">Demand</th>
                <th className="text-right">Production</th>
                <th className="text-right">Begin Inv.</th>
                <th className="text-right">End Inv.</th>
                <th className="text-right">Regular</th>
                <th className="text-right">Overtime</th>
                <th className="text-right">Subcontract</th>
                <th className="text-right">Workers</th>
                <th className="text-right">Total Cost</th>
              </tr>
            </thead>
            <tbody>
              {(currentPlan.months ?? []).map((month, idx) => (
                <tr key={idx}>
                  <td>
                    <span className="font-medium text-gray-900">{month.month}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-900">{(month.forecastedDemand ?? 0).toLocaleString()}</span>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-blue-600">{(month.productionPlan ?? 0).toLocaleString()}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">{(month.beginningInventory ?? 0).toLocaleString()}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">{(month.endingInventory ?? 0).toLocaleString()}</span>
                  </td>
                  <td className="text-right">
                    <div className="text-gray-900">{(month.regularTimeProduction ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-500">
                      {percentText(month.regularTimeProduction, month.regularTimeCapacity, 0)}% used
                    </div>
                  </td>
                  <td className="text-right">
                    <span className={` ${month.overtimeProduction > 0 ? 'text-orange-600 font-medium' : 'text-gray-400'}`}>
                      {(month.overtimeProduction ?? 0).toLocaleString()}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className={` ${month.subcontractingProduction > 0 ? 'text-purple-600 font-medium' : 'text-gray-400'}`}>
                      {(month.subcontractingProduction ?? 0).toLocaleString()}
                    </span>
                  </td>
                  <td className="text-right">
                    <div className="font-medium text-gray-900">{month.requiredWorkers}</div>
                    <div className="text-xs text-gray-500">
                      {month.hiredWorkers > 0 && <span className="text-green-600">+{month.hiredWorkers}</span>}
                      {month.laidOffWorkers > 0 && <span className="text-red-600">-{month.laidOffWorkers}</span>}
                    </div>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-gray-900">{compactMoney(Number(month.totalCost) || 0, month.currency)}</span>
                  </td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-semibold">
                <td className="text-gray-900">TOTAL</td>
                <td className="text-gray-900 text-right">{totalDemand.toLocaleString()}</td>
                <td className="text-blue-600 text-right">{totalProduction.toLocaleString()}</td>
                <td></td>
                <td></td>
                <td className="text-gray-900 text-right">
                  {(currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.regularTimeProduction) || 0), 0).toLocaleString()}
                </td>
                <td className="text-orange-600 text-right">
                  {(currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.overtimeProduction) || 0), 0).toLocaleString()}
                </td>
                <td className="text-purple-600 text-right">
                  {(currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.subcontractingProduction) || 0), 0).toLocaleString()}
                </td>
                <td></td>
                <td className="text-gray-900 text-right">{compactMoney(totalCost, currentPlan.currency)}</td>
              </tr>
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Cost Breakdown */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Cost Breakdown by Month</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Month</th>
                <th className="text-right">Production</th>
                <th className="text-right">Inventory</th>
                <th className="text-right">Overtime</th>
                <th className="text-right">Subcontract</th>
                <th className="text-right">Hiring</th>
                <th className="text-right">Layoff</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {(currentPlan.months ?? []).map((month, idx) => (
                <tr key={idx}>
                  <td>
                    <span className="font-medium text-gray-900">{month.month}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">{compactMoney(Number(month.productionCost) || 0, month.currency)}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">{compactMoney(Number(month.inventoryCost) || 0, month.currency)}</span>
                  </td>
                  <td className="text-right">
                    <span className={` ${month.overtimeCost > 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                      {compactMoney(Number(month.overtimeCost) || 0, month.currency)}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className={` ${month.subcontractingCost > 0 ? 'text-purple-600' : 'text-gray-400'}`}>
                      {compactMoney(Number(month.subcontractingCost) || 0, month.currency)}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className={` ${month.hiringCost > 0 ? 'text-green-600' : 'text-gray-400'}`}>
                      {compactMoney(Number(month.hiringCost) || 0, month.currency)}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className={` ${month.layoffCost > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                      {compactMoney(Number(month.layoffCost) || 0, month.currency)}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-gray-900">{compactMoney(Number(month.totalCost) || 0, month.currency)}</span>
                  </td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-semibold">
                <td className="text-gray-900">TOTAL</td>
                <td className="text-gray-900 text-right">
                  {compactMoney((currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.productionCost) || 0), 0), currentPlan.currency)}
                </td>
                <td className="text-gray-900 text-right">
                  {compactMoney((currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.inventoryCost) || 0), 0), currentPlan.currency)}
                </td>
                <td className="text-orange-600 text-right">
                  {compactMoney((currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.overtimeCost) || 0), 0), currentPlan.currency)}
                </td>
                <td className="text-purple-600 text-right">
                  {compactMoney((currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.subcontractingCost) || 0), 0), currentPlan.currency)}
                </td>
                <td className="text-green-600 text-right">
                  {compactMoney((currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.hiringCost) || 0), 0), currentPlan.currency)}
                </td>
                <td className="text-red-600 text-right">
                  {compactMoney((currentPlan.months ?? []).reduce((sum, m) => sum + (Number(m.layoffCost) || 0), 0), currentPlan.currency)}
                </td>
                <td className="text-gray-900 text-right">
                  {compactMoney(totalCost, currentPlan.currency)}
                </td>
              </tr>
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Modals */}
      <NewPlanModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSave={handleCreatePlan}
        error={saveError}
      />
      <NewPlanModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedPlanForEdit(null);
        }}
        plan={selectedPlanForEdit}
        onSave={handleEditPlan}
        error={saveError}
      />
      <ScenarioComparisonModal
        isOpen={isScenarioModalOpen}
        onClose={() => setIsScenarioModalOpen(false)}
        plans={plans}
        currentPlanId={currentPlan.id}
      />
    </div>
  );
}
