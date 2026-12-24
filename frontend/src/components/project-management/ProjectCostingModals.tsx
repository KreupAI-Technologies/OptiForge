'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState } from 'react';
import {
  X,
  Banknote,
  TrendingUp,
  PieChart,
  FileText,
  Download,
  AlertTriangle,
  Users,
  Target,
  BarChart3,
  Calculator,
  History,
  Lock,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface ProjectCost {
  id: string;
  projectId: string;
  projectName: string;
  projectType: string;
  customer: string;
  startDate: string;
  endDate: string;
  progress: number;
  status: 'In Progress' | 'Completed' | 'On Hold';
  totalBudget: number;
  actualCost: number;
  committedCost: number;
  forecastedCost: number;
  variance: number;
  variancePercent: number;
  costBreakdown: CostBreakdown[];
  profitMargin: number;
  actualProfit: number;
}

interface CostBreakdown {
  category: string;
  budgeted: number;
  actual: number;
  variance: number;
  variancePercent: number;
  status: 'Under Budget' | 'On Budget' | 'Over Budget';
}

// 1. Cost Breakdown Details Modal
interface CostBreakdownModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectCost | null;
}

export function CostBreakdownModal({ isOpen, onClose, project }: CostBreakdownModalProps) {
  if (!isOpen || !project) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <PieChart className="w-4 h-4" />
              <h2 className="text-base font-semibold">Cost Breakdown</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h3 className="font-semibold text-blue-900">{project.projectName}</h3>
            <p className="text-sm text-blue-700">{project.projectId} - {project.customer}</p>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-600 mb-1">Total Budget</p>
              <p className="text-base font-semibold text-gray-900">{currencySign()}{(project.totalBudget ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
              <p className="text-xs text-purple-600 mb-1">Actual Cost</p>
              <p className="text-base font-semibold text-purple-900">{currencySign()}{(project.actualCost ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
              <p className="text-xs text-orange-600 mb-1">Committed</p>
              <p className="text-base font-semibold text-orange-900">{currencySign()}{(project.committedCost ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className={`border rounded-lg p-3 ${project.variance >= 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <p className={`text-xs mb-1 ${project.variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>Variance</p>
              <p className={`text-base font-semibold ${project.variance >= 0 ? 'text-green-900' : 'text-red-900'}`}>
                {currencySign()}{Math.abs(project.variance).toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="text-right">Budgeted</th>
                  <th className="text-right">Actual</th>
                  <th className="text-right">Variance</th>
                  <th className="text-right">%</th>
                  <th className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {(project.costBreakdown ?? []).map((item, index) => (
                  <tr key={index}>
                    <td className="font-medium text-gray-900">{item.category}</td>
                    <td className="text-gray-900 text-right">{currencySign()}{(item.budgeted ?? 0).toLocaleString('en-IN')}</td>
                    <td className="text-gray-900 text-right">{currencySign()}{(item.actual ?? 0).toLocaleString('en-IN')}</td>
                    <td className={`px-4 py-3 font-medium text-right ${item.variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {item.variance >= 0 ? '+' : ''}{currencySign()}{(item.variance ?? 0).toLocaleString('en-IN')}
                    </td>
                    <td className={`px-4 py-3 font-medium text-right ${item.variancePercent >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {item.variancePercent >= 0 ? '+' : ''}{Number(item.variancePercent ?? 0).toFixed(1)}%
                    </td>
                    <td className="text-center">
                      <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                        item.status === 'Under Budget' ? 'bg-green-100 text-green-700' :
                        item.status === 'On Budget' ? 'bg-blue-100 text-blue-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// 2. Add Cost Entry Modal
interface AddCostEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectCost | null;
  onAdd: (entry: any) => void;
}

export function AddCostEntryModal({ isOpen, onClose, project, onAdd }: AddCostEntryModalProps) {
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [vendor, setVendor] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = () => {
    onAdd({
      projectId: project?.id,
      category,
      description,
      amount: parseFloat(amount),
      date,
      vendor,
      invoiceNumber,
      notes,
    });
  };

  if (!isOpen || !project) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Banknote className="w-4 h-4" />
              <h2 className="text-base font-semibold">Add Cost Entry</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <p className="text-sm font-medium text-green-900">{project.projectName}</p>
            <p className="text-xs text-green-700">{project.projectId}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select category</option>
                <option value="Materials">Materials</option>
                <option value="Labor">Labor</option>
                <option value="Equipment">Equipment</option>
                <option value="Subcontractors">Subcontractors</option>
                <option value="Overheads">Overheads</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount ({currencySign()}) *</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="0.00"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Brief description"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Number</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="INV-001"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Vendor</label>
            <input
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Vendor name"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Additional notes"
            />
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!category || !description || !amount || !date}
          >
            Add Cost Entry
          </Button>
        </div>
      </div>
    </div>
  );
}

// 3. Cost Variance Analysis Modal
interface CostVarianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectCost | null;
}

export function CostVarianceModal({ isOpen, onClose, project }: CostVarianceModalProps) {
  if (!isOpen || !project) return null;

  const isOverBudget = project.variance < 0;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <TrendingUp className="w-4 h-4" />
              <h2 className="text-base font-semibold">Cost Variance Analysis</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
            <h3 className="font-semibold text-orange-900">{project.projectName}</h3>
            <p className="text-sm text-orange-700">{project.projectId}</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 mb-1">Budget</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{(project.totalBudget ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 mb-1">Actual + Committed</p>
              <p className="text-xl font-semibold text-gray-900">
                {currencySign()}{(project.actualCost + project.committedCost).toLocaleString('en-IN')}
              </p>
            </div>
            <div className={`border rounded-lg p-3 ${isOverBudget ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
              <p className={`text-xs mb-1 ${isOverBudget ? 'text-red-600' : 'text-green-600'}`}>Variance</p>
              <p className={`text-xl font-semibold ${isOverBudget ? 'text-red-900' : 'text-green-900'}`}>
                {isOverBudget ? '-' : '+'}{currencySign()}{Math.abs(project.variance).toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <h4 className="font-semibold text-gray-900 mb-2">Variance Analysis</h4>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Budget Utilization:</span>
                <span className="font-semibold text-gray-900">
                  {percentText(project.actualCost, project.totalBudget, 1)}%
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Forecasted Final Cost:</span>
                <span className="font-semibold text-gray-900">{currencySign()}{(project.forecastedCost ?? 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Forecasted Variance:</span>
                <span className={`font-semibold ${project.forecastedCost > project.totalBudget ? 'text-red-600' : 'text-green-600'}`}>
                  {currencySign()}{Math.abs(project.totalBudget - project.forecastedCost).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Project Progress:</span>
                <span className="font-semibold text-gray-900">{project.progress}%</span>
              </div>
            </div>
          </div>

          <div className={`border rounded-lg p-3 ${isOverBudget ? 'bg-yellow-50 border-yellow-200' : 'bg-green-50 border-green-200'}`}>
            <div className="flex items-start gap-2">
              {isOverBudget && <AlertTriangle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />}
              <div>
                <h4 className={`font-semibold ${isOverBudget ? 'text-yellow-900' : 'text-green-900'}`}>
                  {isOverBudget ? 'Cost Overrun Alert' : 'Within Budget'}
                </h4>
                <p className={`text-sm mt-1 ${isOverBudget ? 'text-yellow-800' : 'text-green-800'}`}>
                  {isOverBudget
                    ? `Project is forecasted to exceed budget by ${currencySign()}${Math.abs(project.forecastedCost - project.totalBudget).toLocaleString('en-IN')}. Review spending and implement cost control measures.`
                    : `Project is on track to remain within budget. Continue monitoring expenses closely.`
                  }
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h4 className="font-semibold text-gray-900 mb-2">Category Variances</h4>
            <div className="space-y-2">
              {(project.costBreakdown ?? []).map((item, index) => (
                <div key={index} className="flex justify-between items-center">
                  <span className="text-sm text-gray-700">{item.category}:</span>
                  <span className={`text-sm font-semibold ${item.variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {item.variance >= 0 ? '+' : ''}{currencySign()}{(item.variance ?? 0).toLocaleString('en-IN')} ({Number(item.variancePercent ?? 0).toFixed(1)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// 4. Profit Margin Analysis Modal
interface ProfitMarginModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectCost | null;
}

export function ProfitMarginModal({ isOpen, onClose, project }: ProfitMarginModalProps) {
  if (!isOpen || !project) return null;

  const projectedRevenue = project.totalBudget;
  const projectedCost = project.forecastedCost;
  const projectedProfit = projectedRevenue - projectedCost;
  const projectedMargin = (projectedProfit / projectedRevenue) * 100;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Target className="w-4 h-4" />
              <h2 className="text-base font-semibold">Profit Margin Analysis</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3">
            <h3 className="font-semibold text-indigo-900">{project.projectName}</h3>
            <p className="text-sm text-indigo-700">{project.projectId}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-2">Target Profit Margin</p>
              <p className="text-xl font-semibold text-gray-900">{project.profitMargin}%</p>
              <p className="text-xs text-gray-600 mt-1">
                {currencySign()}{(project.totalBudget * project.profitMargin / 100).toLocaleString('en-IN')}
              </p>
            </div>
            <div className={`border rounded-lg p-3 ${projectedMargin >= project.profitMargin ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <p className={`text-sm mb-2 ${projectedMargin >= project.profitMargin ? 'text-green-600' : 'text-red-600'}`}>
                Projected Margin
              </p>
              <p className={`text-xl font-semibold ${projectedMargin >= project.profitMargin ? 'text-green-900' : 'text-red-900'}`}>
                {projectedMargin.toFixed(1)}%
              </p>
              <p className={`text-xs mt-1 ${projectedMargin >= project.profitMargin ? 'text-green-700' : 'text-red-700'}`}>
                {currencySign()}{projectedProfit.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <h4 className="font-semibold text-gray-900 mb-2">Financial Summary</h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Total Revenue:</span>
                  <span className="font-semibold text-gray-900">{currencySign()}{projectedRevenue.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Forecasted Cost:</span>
                  <span className="font-semibold text-gray-900">{currencySign()}{projectedCost.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Projected Profit:</span>
                  <span className={`font-semibold ${projectedProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {currencySign()}{projectedProfit.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Actual Profit (Current):</span>
                  <span className={`font-semibold ${project.actualProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {currencySign()}{(project.actualProfit ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Margin Gap:</span>
                  <span className={`font-semibold ${projectedMargin >= project.profitMargin ? 'text-green-600' : 'text-red-600'}`}>
                    {(projectedMargin - project.profitMargin).toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Status:</span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    projectedMargin >= project.profitMargin
                      ? 'bg-green-100 text-green-700'
                      : 'bg-red-100 text-red-700'
                  }`}>
                    {projectedMargin >= project.profitMargin ? 'On Track' : 'At Risk'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className={`border rounded-lg p-3 ${
            projectedMargin >= project.profitMargin
              ? 'bg-green-50 border-green-200'
              : 'bg-yellow-50 border-yellow-200'
          }`}>
            <div className="flex items-start gap-2">
              {projectedMargin < project.profitMargin && (
                <AlertTriangle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
              )}
              <div>
                <h4 className={`font-semibold ${
                  projectedMargin >= project.profitMargin ? 'text-green-900' : 'text-yellow-900'
                }`}>
                  {projectedMargin >= project.profitMargin ? 'Profit Target On Track' : 'Profit Margin Risk'}
                </h4>
                <p className={`text-sm mt-1 ${
                  projectedMargin >= project.profitMargin ? 'text-green-800' : 'text-yellow-800'
                }`}>
                  {projectedMargin >= project.profitMargin
                    ? `Project is on track to meet the ${project.profitMargin}% profit margin target with a projected margin of ${projectedMargin.toFixed(1)}%.`
                    : `Project margin is below target. Current projection is ${projectedMargin.toFixed(1)}% vs target of ${project.profitMargin}%. Review costs and consider value engineering.`
                  }
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// 5. Cost Forecast Modal
interface CostForecastModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectCost | null;
}

export function CostForecastModal({ isOpen, onClose, project }: CostForecastModalProps) {
  const [forecastMethod, setForecastMethod] = useState('Earned Value');

  if (!isOpen || !project) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Calculator className="w-4 h-4" />
              <h2 className="text-base font-semibold">Cost Forecast</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
            <h3 className="font-semibold text-purple-900">{project.projectName}</h3>
            <p className="text-sm text-purple-700">Progress: {project.progress}%</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Forecast Method</label>
            <select
              value={forecastMethod}
              onChange={(e) => setForecastMethod(e.target.value)}
              className="h-8 w-full max-w-xs rounded border border-gray-300 px-2 text-sm"
            >
              <option>Earned Value</option>
              <option>Linear Projection</option>
              <option>Historical Average</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 mb-1">Budget (BAC)</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{(project.totalBudget ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 mb-1">Actual Cost (AC)</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{(project.actualCost ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 mb-1">Estimate at Completion</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{(project.forecastedCost ?? 0).toLocaleString('en-IN')}</p>
            </div>
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <h4 className="font-semibold text-gray-900 mb-2">Forecast Metrics</h4>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Cost Performance Index (CPI):</span>
                <span className="font-semibold text-gray-900">
                  {((project.totalBudget * project.progress / 100) / project.actualCost).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Estimate to Complete (ETC):</span>
                <span className="font-semibold text-gray-900">
                  {currencySign()}{(project.forecastedCost - project.actualCost).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Variance at Completion (VAC):</span>
                <span className={`font-semibold ${project.totalBudget - project.forecastedCost >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {currencySign()}{Math.abs(project.totalBudget - project.forecastedCost).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">To Complete Performance Index:</span>
                <span className="font-semibold text-gray-900">
                  {((project.totalBudget - (project.totalBudget * project.progress / 100)) / (project.totalBudget - project.actualCost)).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// 6. Resource Cost Analysis Modal
interface ResourceCostModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectCost | null;
}

export function ResourceCostModal({ isOpen, onClose, project }: ResourceCostModalProps) {
  if (!isOpen || !project) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Users className="w-4 h-4" />
              <h2 className="text-base font-semibold">Resource Cost Analysis</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-teal-50 border border-teal-200 rounded-lg p-3">
            <h3 className="font-semibold text-teal-900">{project.projectName}</h3>
            <p className="text-sm text-teal-700">Resource cost distribution and utilization</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(project.costBreakdown ?? []).filter(c => c.category === 'Labor' || c.category === 'Subcontractors').map((item, index) => (
              <div key={index} className="bg-white border border-gray-200 rounded-lg p-3">
                <h4 className="font-semibold text-gray-900 mb-2">{item.category}</h4>
                <div className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Budgeted:</span>
                    <span className="font-medium">{currencySign()}{(item.budgeted ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Actual:</span>
                    <span className="font-medium">{currencySign()}{(item.actual ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Utilization:</span>
                    <span className="font-medium">{percentText(item.actual, item.budgeted, 1)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <h4 className="font-semibold text-gray-900 mb-2">Total Resource Costs</h4>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Total Resource Budget:</span>
                <span className="font-semibold text-gray-900">
                  {currencySign()}{(project.costBreakdown ?? []).filter(c => c.category === 'Labor' || c.category === 'Subcontractors')
                    .reduce((sum, item) => sum + (Number(item.budgeted) || 0), 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Total Resource Actual:</span>
                <span className="font-semibold text-gray-900">
                  {currencySign()}{(project.costBreakdown ?? []).filter(c => c.category === 'Labor' || c.category === 'Subcontractors')
                    .reduce((sum, item) => sum + (Number(item.actual) || 0), 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Resource Cost % of Total:</span>
                <span className="font-semibold text-gray-900">
                  {(((project.costBreakdown ?? []).filter(c => c.category === 'Labor' || c.category === 'Subcontractors')
                    .reduce((sum, item) => sum + (Number(item.actual) || 0), 0) / project.actualCost) * 100).toFixed(1)}%
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// 7. Cost Comparison Modal
interface CostComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: ProjectCost[];
}

export function CostComparisonModal({ isOpen, onClose, projects }: CostComparisonModalProps) {
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);

  if (!isOpen) return null;

  const compareProjects = projects.filter(p => selectedProjects.includes(p.id));

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BarChart3 className="w-4 h-4" />
              <h2 className="text-base font-semibold">Project Cost Comparison</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Projects to Compare</label>
            <div className="grid grid-cols-2 gap-2">
              {projects.slice(0, 6).map((project) => (
                <label key={project.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedProjects.includes(project.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedProjects([...selectedProjects, project.id]);
                      } else {
                        setSelectedProjects(selectedProjects.filter(id => id !== project.id));
                      }
                    }}
                    className="w-4 h-4 text-pink-600 border-gray-300 rounded"
                  />
                  <span className="text-sm text-gray-700">{project.projectName}</span>
                </label>
              ))}
            </div>
          </div>

          {compareProjects.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead>
                  <tr>
                    <th>Metric</th>
                    {compareProjects.map((project) => (
                      <th key={project.id} className="text-right">
                        {project.projectId}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-medium text-gray-900">Budget</td>
                    {compareProjects.map((p) => (
                      <td key={p.id} className="text-gray-900 text-right">
                        {currencySign()}{(p.totalBudget ?? 0).toLocaleString('en-IN')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-gray-900">Actual Cost</td>
                    {compareProjects.map((p) => (
                      <td key={p.id} className="text-gray-900 text-right">
                        {currencySign()}{(p.actualCost ?? 0).toLocaleString('en-IN')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-gray-900">Variance</td>
                    {compareProjects.map((p) => (
                      <td key={p.id} className={`px-4 py-3 font-medium text-right ${p.variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {p.variance >= 0 ? '+' : ''}{currencySign()}{(p.variance ?? 0).toLocaleString('en-IN')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-gray-900">Progress</td>
                    {compareProjects.map((p) => (
                      <td key={p.id} className="text-gray-900 text-right">
                        {p.progress}%
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-medium text-gray-900">Profit Margin</td>
                    {compareProjects.map((p) => (
                      <td key={p.id} className="text-gray-900 text-right">
                        {p.profitMargin}%
                      </td>
                    ))}
                  </tr>
                </tbody>
              </DataGrid>
            </div>
          )}
        </div>

        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// 8-12: Additional Modals (simplified for space)

export function CostReportModal({ isOpen, onClose, project }: { isOpen: boolean; onClose: () => void; project: ProjectCost | null }) {
  if (!isOpen || !project) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full">
        <div className="p-3 rounded-t-lg border-b border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileText className="w-4 h-4" />
              <h2 className="text-base font-semibold">Cost Report</h2>
            </div>
            <button onClick={onClose} className="text-gray-600 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3">
          <p className="text-gray-600">Cost report for {project.projectName}</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ExportCostDataModal({ isOpen, onClose, onExport }: { isOpen: boolean; onClose: () => void; onExport: (format: string) => void }) {
  const [format, setFormat] = useState('Excel');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Download className="w-4 h-4" />
              <h2 className="text-base font-semibold">Export Cost Data</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Export Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>Excel</option>
              <option>PDF</option>
              <option>CSV</option>
            </select>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onExport(format)}>
            Export
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CostHistoryModal({ isOpen, onClose, project }: { isOpen: boolean; onClose: () => void; project: ProjectCost | null }) {
  if (!isOpen || !project) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <History className="w-4 h-4" />
              <h2 className="text-base font-semibold">Cost History</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3 space-y-2 max-h-[60vh] overflow-y-auto">
          <p className="text-gray-600">Cost entries posted for {project.projectName}</p>
          {(!(project as any).entries || (project as any).entries.length === 0) && (
            <p className="text-sm text-gray-500">No cost entries yet. Use Add Cost to post one.</p>
          )}
          {[...(((project as any).entries ?? []) as any[])].reverse().map((e) => (
            <div key={e.id} className="flex items-center justify-between border border-gray-200 rounded-lg p-3 text-sm">
              <div>
                <p className="font-medium text-gray-900">{e.category}{e.description ? ` — ${e.description}` : ''}</p>
                <p className="text-xs text-gray-500">
                  {e.date} · {e.by}{e.vendor ? ` · ${e.vendor}` : ''}{e.invoiceNumber ? ` · inv ${e.invoiceNumber}` : ''}
                </p>
              </div>
              <span className="font-semibold text-gray-900">{currencySign()}{Number(e.amount).toLocaleString('en-IN')}</span>
            </div>
          ))}
          {(project as any).approvalStatus && (project as any).approvalStatus !== 'none' && (
            <p className="text-sm text-gray-700 pt-2 border-t">
              Approval: {(project as any).approvalStatus}
              {(project as any).approver ? ` (approver ${(project as any).approver})` : ''}
              {(project as any).approvedBy ? ` · decided by ${(project as any).approvedBy}` : ''}
              {(project as any).approvalComments ? ` · ${(project as any).approvalComments}` : ''}
            </p>
          )}
        </div>
        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end">
          <Button onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CostApprovalModal({ isOpen, onClose, onSubmit }: { isOpen: boolean; onClose: () => void; onSubmit: (data: any) => void }) {
  const [approver, setApprover] = useState('');
  const [comments, setComments] = useState('');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Lock className="w-4 h-4" />
              <h2 className="text-base font-semibold">Submit for Approval</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Approver</label>
            <select value={approver} onChange={(e) => setApprover(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="">Select approver</option>
              <option value="manager">Project Manager</option>
              <option value="director">Finance Director</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Comments</label>
            <textarea value={comments} onChange={(e) => setComments(e.target.value)} rows={4} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSubmit({ approver, comments })} disabled={!approver}>
            Submit
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CostAlertModal({ isOpen, onClose, onSave }: { isOpen: boolean; onClose: () => void; onSave: (data: any) => void }) {
  const [threshold, setThreshold] = useState('90');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-4 h-4" />
              <h2 className="text-base font-semibold">Cost Alert Settings</h2>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3">
          <label className="block text-sm font-medium text-gray-700 mb-1">Alert Threshold (%)</label>
          <input type="number" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
        </div>
        <div className="bg-gray-50 px-3 py-2 rounded-b-lg flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave({ threshold })}>Save</Button>
        </div>
      </div>
    </div>
  );
}
