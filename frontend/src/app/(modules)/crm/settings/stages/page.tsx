'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, GripVertical, Edit, Trash2, CheckCircle, Clock, Target, TrendingUp, AlertCircle, ChevronUp, ChevronDown } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { crmService } from '@/services/crm.service';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

interface DealStage {
  id: string;
  name: string;
  description: string;
  order: number;
  probability: number;
  color: string;
  isActive: boolean;
  rottenDays: number;
  dealsCount: number;
  totalValue: number;
  avgDealSize: number;
  avgDaysInStage: number;
  conversionRate: number;
  createdDate: string; currency?: string;
}

export default function DealStagesPage() {
  const router = useRouter();
  const [stages, setStages] = useState<DealStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [stageToDelete, setStageToDelete] = useState<DealStage | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await crmService.pipelineStageConfigs.getAll();
        const rows = Array.isArray(data) ? data : [];
        if (!mounted) return;
        setStages(
          rows.map((s: any): DealStage => ({
            id: String(s.id),
            name: s.name ?? '',
            description: s.description ?? '',
            order: Number(s.orderIndex ?? s.order ?? 0),
            probability: Number(s.probability ?? 0),
            color: s.color ?? 'blue',
            isActive: s.active ?? s.isActive ?? true,
            rottenDays: Number(s.rottenDays ?? 0),
            dealsCount: Number(s.dealsCount ?? 0),
            totalValue: Number(s.totalValue ?? 0),
            avgDealSize: Number(s.avgDealSize ?? 0),
            avgDaysInStage: Number(s.avgDaysInStage ?? 0),
            conversionRate: Number(s.conversionRate ?? 0),
            createdDate: s.createdAt ?? s.createdDate ?? '', currency: s.currency,
          })),
        );
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message || 'Failed to load stages');
        setStages([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleAddStage = () => {
    router.push('/crm/settings/stages/add');
  };

  const handleEditStage = (stage: DealStage) => {
    router.push(`/crm/settings/stages/edit/${stage.id}`);
  };

  const handleDeleteClick = (stage: DealStage) => {
    setStageToDelete(stage);
    setShowDeleteDialog(true);
  };

  const confirmDelete = () => {
    if (stageToDelete) {
      setStages(stages.filter(s => s.id !== stageToDelete.id));
      setShowDeleteDialog(false);
      setStageToDelete(null);
    }
  };

  const getColorClasses = (color: string) => {
    const colors: { [key: string]: { bg: string; text: string; border: string; gradient: string } } = {
      blue: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-300', gradient: 'bg-primary-600' },
      purple: { bg: 'bg-purple-100', text: 'text-purple-700', border: 'border-purple-300', gradient: 'bg-primary-600' },
      yellow: { bg: 'bg-yellow-100', text: 'text-yellow-700', border: 'border-yellow-300', gradient: 'bg-amber-600' },
      orange: { bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-300', gradient: 'bg-orange-600' },
      teal: { bg: 'bg-teal-100', text: 'text-teal-700', border: 'border-teal-300', gradient: 'bg-green-600' },
      green: { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-300', gradient: 'bg-green-600' },
      red: { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-300', gradient: 'bg-red-600' },
    };
    return colors[color] || colors.blue;
  };

  const moveStage = (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === stages.length - 1)
    ) {
      return;
    }

    const newStages = [...stages];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [newStages[index], newStages[targetIndex]] = [newStages[targetIndex], newStages[index]];

    // Update order values
    newStages.forEach((stage, idx) => {
      stage.order = idx + 1;
    });

    setStages(newStages);
  };

  const stats = {
    totalStages: stages.filter(s => s.isActive).length,
    totalDeals: stages.reduce((sum, s) => sum + (Number(s.dealsCount) || 0), 0),
    totalValue: stages.filter(s => s.probability > 0 && s.probability < 100).reduce((sum, s) => sum + (Number(s.totalValue) || 0), 0),
    avgConversion: Math.round(
      stages.filter(s => s.probability > 0 && s.probability < 100).reduce((sum, s) => sum + (Number(s.conversionRate) || 0), 0) /
      (stages.filter(s => s.probability > 0 && s.probability < 100).length || 1)
    ),
  };

  return (
    <div className="p-3">
      {error && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="mb-2">
        <div className="flex justify-end mb-2">
          <Button
            onClick={handleAddStage}
          >
            <Plus />
            Add Stage
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Target className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalStages}</div>
            <div className="text-gray-600">Active Stages</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <TrendingUp className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalDeals}</div>
            <div className="text-gray-600">Total Deals</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <CheckCircle className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.totalValue) || 0, sharedCurrency(stages))}</div>
            <div className="text-gray-600">Pipeline Value</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <TrendingUp className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.avgConversion}%</div>
            <div className="text-gray-600">Avg Conversion</div>
          </div>
        </div>

        {/* Pipeline Visualization */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Pipeline Flow</h2>
          <div className="flex items-center gap-2 overflow-x-auto pb-3">
            {stages
              .filter(s => s.probability > 0 && s.probability < 100)
              .map((stage, index, array) => (
                <div key={stage.id} className="flex items-center flex-shrink-0">
                  <div className={`px-3 py-2 rounded-lg border-2 ${getColorClasses(stage.color).border} ${getColorClasses(stage.color).bg} min-w-[200px]`}>
                    <div className={`font-semibold ${getColorClasses(stage.color).text} mb-1`}>
                      {stage.name}
                    </div>
                    <div className="text-sm text-gray-700">
                      {stage.dealsCount} deals • {compactMoney(Number(stage.totalValue) || 0, stage.currency)}
                    </div>
                    <div className="text-xs text-gray-600 mt-1">
                      {stage.probability}% probability
                    </div>
                  </div>
                  {index < array.length - 1 && (
                    <div className="flex items-center mx-2">
                      <div className="w-8 h-0.5 bg-gray-300"></div>
                      <div className="w-0 h-0 border-t-4 border-b-4 border border-transparent border-gray-200"></div>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Stages List */}
      <div className="space-y-2">
        {stages.map((stage, index) => {
          const colorClasses = getColorClasses(stage.color);

          return (
            <div
              key={stage.id}
              className="bg-white rounded-lg border border-gray-200 p-3"
            >
              <div className="flex items-start gap-2">
                {/* Drag Handle & Order Controls */}
                <div className="flex flex-col items-center gap-1">
                  <button
                    onClick={() => moveStage(index, 'up')}
                    disabled={index === 0}
                    className={`p-1 rounded hover:bg-gray-100 ${index === 0 ? 'opacity-30 cursor-not-allowed' : ''}`}
                  >
                    <ChevronUp className="w-4 h-4 text-gray-600" />
                  </button>
                  <GripVertical className="w-4 h-4 text-gray-400" />
                  <button
                    onClick={() => moveStage(index, 'down')}
                    disabled={index === stages.length - 1}
                    className={`p-1 rounded hover:bg-gray-100 ${index === stages.length - 1 ? 'opacity-30 cursor-not-allowed' : ''}`}
                  >
                    <ChevronDown className="w-4 h-4 text-gray-600" />
                  </button>
                </div>

                {/* Stage Content */}
                <div className="flex-1">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-xl font-semibold text-gray-400">#{stage.order}</span>
                        <h3 className="text-sm font-semibold text-gray-900">{stage.name}</h3>
                        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${colorClasses.bg} ${colorClasses.text}`}>
                          {stage.color}
                        </span>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          stage.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                        }`}>
                          {stage.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mb-2">{stage.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        onClick={() => handleEditStage(stage)}
                      >
                        <Edit />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleDeleteClick(stage)}
                      >
                        <Trash2 />
                        <span className="text-red-600">Delete</span>
                      </Button>
                    </div>
                  </div>

                  {/* Stage Metrics */}
                  <div className="grid grid-cols-6 gap-2 mb-2">
                    <div className={` ${colorClasses.gradient} rounded-lg p-3 text-white`}>
                      <div className="flex items-center gap-1 opacity-80 mb-1">
                        <Target className="w-3 h-3" />
                        <span className="text-xs font-medium">Probability</span>
                      </div>
                      <div className="text-xl font-semibold">{stage.probability}%</div>
                    </div>

                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="flex items-center gap-1 text-gray-600 mb-1">
                        <TrendingUp className="h-4 w-4 text-gray-400" />
                        <span className="text-xs font-medium">Deals</span>
                      </div>
                      <div className="text-xl font-semibold text-gray-900">{stage.dealsCount}</div>
                    </div>

                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="flex items-center gap-1 text-gray-600 mb-1">
                        <CheckCircle className="h-4 w-4 text-gray-400" />
                        <span className="text-xs font-medium">Total Value</span>
                      </div>
                      <div className="text-xl font-semibold text-gray-900">
                        {compactMoney(Number(stage.totalValue) || 0, stage.currency)}
                      </div>
                    </div>

                    <div className="bg-white border border-gray-200 rounded-lg p-3">
                      <div className="flex items-center gap-1 text-purple-700 mb-1">
                        <TrendingUp className="w-3 h-3" />
                        <span className="text-xs font-medium">Avg Deal Size</span>
                      </div>
                      <div className="text-base font-semibold text-purple-900">
                        {currencySign(stage.currency)}{(stage.avgDealSize ?? 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="flex items-center gap-1 text-gray-600 mb-1">
                        <Clock className="h-4 w-4 text-gray-400" />
                        <span className="text-xs font-medium">Avg Days</span>
                      </div>
                      <div className="text-xl font-semibold text-gray-900">{stage.avgDaysInStage}</div>
                    </div>

                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                      <div className="flex items-center gap-1 text-gray-600 mb-1">
                        <Target className="h-4 w-4 text-gray-400" />
                        <span className="text-xs font-medium">Conversion</span>
                      </div>
                      <div className="text-xl font-semibold text-gray-900">{Number(stage.conversionRate ?? 0).toFixed(1)}%</div>
                    </div>
                  </div>

                  {/* Stage Settings */}
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-gray-100">
                    <div>
                      <div className="text-xs text-gray-600 mb-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        Rotten After
                      </div>
                      <div className="text-sm font-semibold text-gray-900">
                        {stage.rottenDays > 0 ? `${stage.rottenDays} days` : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-600 mb-1">Created Date</div>
                      <div className="text-sm font-semibold text-gray-900">
                        {dateText(stage.createdDate)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-600 mb-1">Order Position</div>
                      <div className="text-sm font-semibold text-gray-900">
                        {stage.order} of {stages.length}
                      </div>
                    </div>
                  </div>

                  {/* Conversion Rate Bar */}
                  {stage.probability > 0 && stage.probability < 100 && (
                    <div className="mt-3 pt-3 border-t border-gray-100">
                      <div className="flex justify-between text-xs text-gray-600 mb-2">
                        <span>Stage Conversion Rate</span>
                        <span className="font-medium">{Number(stage.conversionRate ?? 0).toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={` ${colorClasses.gradient} h-2 rounded-full`}
                          style={{ width: `${stage.conversionRate}%` }}
                        ></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => {
          setShowDeleteDialog(false);
          setStageToDelete(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Deal Stage"
        message={stageToDelete ? `Are you sure you want to delete "${stageToDelete.name}" stage? This action cannot be undone. All deals in this stage will need to be reassigned.` : ''}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
