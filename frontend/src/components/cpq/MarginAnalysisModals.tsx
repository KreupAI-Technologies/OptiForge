'use client';

import React, { useState } from 'react';
import { X, Plus, Shield, Target, DollarSign, Percent, AlertCircle, CheckCircle, TrendingUp, TrendingDown, Award, Zap, Lightbulb, Save } from 'lucide-react';
import { QuoteMarginAnalysis, MarginGuardrail, GuardrailType, ProductMargin } from './MarginAnalysis';

// Create/Edit Guardrail Modal
interface GuardrailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  guardrail?: MarginGuardrail | null;
}

export const GuardrailModal: React.FC<GuardrailModalProps> = ({ isOpen, onClose, onSave, guardrail }) => {
  const [formData, setFormData] = useState({
    name: guardrail?.name || '',
    type: guardrail?.type || 'min_margin' as GuardrailType,
    threshold: guardrail?.threshold || 20,
    enabled: guardrail?.enabled ?? true,
    action: guardrail?.action || 'warn' as 'warn' | 'block' | 'require_approval',
    notifyRoles: guardrail?.notifyRoles || ['sales_manager'],
    description: guardrail?.description || '',
  });

  const [notifyRoleInput, setNotifyRoleInput] = useState('');

  const handleAddNotifyRole = () => {
    if (notifyRoleInput.trim() && !formData.notifyRoles.includes(notifyRoleInput.trim())) {
      setFormData({
        ...formData,
        notifyRoles: [...formData.notifyRoles, notifyRoleInput.trim()],
      });
      setNotifyRoleInput('');
    }
  };

  const handleRemoveNotifyRole = (role: string) => {
    setFormData({
      ...formData,
      notifyRoles: (formData.notifyRoles ?? []).filter(r => r !== role),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      id: guardrail?.id || `grd-${Date.now()}`,
      ...formData,
    });
    onClose();
  };

  if (!isOpen) return null;

  const typeLabels: Record<GuardrailType, string> = {
    min_margin: 'Minimum Margin',
    max_discount: 'Maximum Discount',
    floor_price: 'Floor Price',
    target_margin: 'Target Margin',
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-3 py-2 flex items-center justify-between">
          <h2 className="text-xl font-bold">{guardrail ? 'Edit' : 'Create'} Margin Guardrail</h2>
          <button onClick={onClose} className="text-white hover:bg-white/20 rounded p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3">
          {/* Basic Info */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Guardrail Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enterprise Minimum Margin"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={2}
              placeholder="Brief description of this guardrail..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type *</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value as GuardrailType })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                {Object.entries(typeLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Threshold * {formData.type.includes('margin') || formData.type.includes('discount') ? '(%)' : '($)'}
              </label>
              <input
                type="number"
                value={formData.threshold}
                onChange={(e) => setFormData({ ...formData, threshold: parseFloat(e.target.value) })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                step="0.1"
                min="0"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Action When Violated *</label>
            <select
              value={formData.action}
              onChange={(e) => setFormData({ ...formData, action: e.target.value as any })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="warn">Warning Only</option>
              <option value="require_approval">Require Approval</option>
              <option value="block">Block Deal</option>
            </select>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div className="p-2 bg-blue-50 border border-blue-200 rounded text-xs">
                <p className="font-semibold text-blue-900">Warning Only</p>
                <p className="text-blue-700">Shows alert, allows override</p>
              </div>
              <div className="p-2 bg-yellow-50 border border-yellow-200 rounded text-xs">
                <p className="font-semibold text-yellow-900">Require Approval</p>
                <p className="text-yellow-700">Needs manager approval</p>
              </div>
              <div className="p-2 bg-red-50 border border-red-200 rounded text-xs">
                <p className="font-semibold text-red-900">Block Deal</p>
                <p className="text-red-700">Prevents deal from proceeding</p>
              </div>
            </div>
          </div>

          {/* Notify Roles */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notify Roles</label>
            <div className="flex items-center space-x-2 mb-2">
              <input
                type="text"
                value={notifyRoleInput}
                onChange={(e) => setNotifyRoleInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddNotifyRole())}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="sales_manager, director, etc."
              />
              <button
                type="button"
                onClick={handleAddNotifyRole}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(formData.notifyRoles ?? []).map((role) => (
                <span
                  key={role}
                  className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm flex items-center space-x-1"
                >
                  <span>{role}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveNotifyRole(role)}
                    className="hover:bg-blue-200 rounded-full p-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Enable/Disable */}
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="enabled"
              checked={formData.enabled}
              onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="enabled" className="text-sm font-medium text-gray-700 cursor-pointer">
              Enable this guardrail immediately
            </label>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
            >
              <Save className="h-4 w-4" />
              <span>{guardrail ? 'Update' : 'Create'} Guardrail</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// View Quote Detail Modal
interface ViewQuoteDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  quote: QuoteMarginAnalysis | null;
  targetMargin: number;
}

export const ViewQuoteDetailModal: React.FC<ViewQuoteDetailModalProps> = ({ isOpen, onClose, quote, targetMargin }) => {
  if (!isOpen || !quote) return null;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'excellent': return 'bg-purple-100 text-purple-800';
      case 'healthy': return 'bg-green-100 text-green-800';
      case 'warning': return 'bg-yellow-100 text-yellow-800';
      case 'critical': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const marginVsTarget = quote.marginPercent - targetMargin;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full  max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-3 py-2 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">{quote.quoteName}</h2>
            <p className="text-sm opacity-90">{quote.customer}</p>
          </div>
          <button onClick={onClose} className="text-white hover:bg-white/20 rounded p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-blue-50 rounded-lg p-3 border-l-4 border-blue-500">
              <p className="text-sm text-blue-600 mb-1">Total Revenue</p>
              <p className="text-2xl font-bold text-blue-900">${(quote.totalRevenue ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-orange-50 rounded-lg p-3 border-l-4 border-orange-500">
              <p className="text-sm text-orange-600 mb-1">Total Cost</p>
              <p className="text-2xl font-bold text-orange-900">${(quote.totalCost ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-green-50 rounded-lg p-3 border-l-4 border-green-500">
              <p className="text-sm text-green-600 mb-1">Total Margin</p>
              <p className="text-2xl font-bold text-green-900">${(quote.totalMargin ?? 0).toLocaleString()}</p>
            </div>
            <div className={`rounded-lg p-3 border-l-4 ${getStatusColor(quote.status)} border-l-${quote.status === 'excellent' ? 'purple' : quote.status === 'healthy' ? 'green' : quote.status === 'warning' ? 'yellow' : 'red'}-500`}>
              <p className="text-sm mb-1">Margin %</p>
              <p className="text-2xl font-bold">{Number(quote.marginPercent ?? 0).toFixed(1)}%</p>
              <div className="flex items-center mt-1 text-xs">
                {marginVsTarget >= 0 ? (
                  <>
                    <TrendingUp className="h-3 w-3 mr-1" />
                    <span>+{marginVsTarget.toFixed(1)}% vs target</span>
                  </>
                ) : (
                  <>
                    <TrendingDown className="h-3 w-3 mr-1" />
                    <span>{marginVsTarget.toFixed(1)}% vs target</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Margin Status */}
          <div className={`rounded-lg p-3 ${getStatusColor(quote.status)}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {quote.status === 'excellent' && <Award className="h-5 w-5" />}
                {quote.status === 'healthy' && <CheckCircle className="h-5 w-5" />}
                {quote.status === 'warning' && <AlertCircle className="h-5 w-5" />}
                {quote.status === 'critical' && <AlertCircle className="h-5 w-5" />}
                <span className="font-semibold">
                  {quote.status === 'excellent' && 'Excellent - Well above target margin'}
                  {quote.status === 'healthy' && 'Healthy - Meeting or exceeding target margin'}
                  {quote.status === 'warning' && 'Warning - Below target margin'}
                  {quote.status === 'critical' && 'Critical - Significantly below target margin'}
                </span>
              </div>
              <span className="text-sm">Target: {targetMargin}%</span>
            </div>
          </div>

          {/* Product Breakdown */}
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Product-Level Margin Analysis ({(quote.products ?? []).length} items)</h3>
            <div className="space-y-3">
              {(quote.products ?? []).map((product) => (
                <div key={product.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <h4 className="font-semibold text-gray-900">{product.productName}</h4>
                        <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs">{product.category}</span>
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${getStatusColor(product.status)}`}>
                          {Number(product.marginPercent ?? 0).toFixed(1)}% margin
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">Quantity: {product.quantity}</p>
                      <p className="text-lg font-bold text-blue-600">${(product.totalRevenue ?? 0).toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-6 gap-3 text-sm">
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Base Price</p>
                      <p className="font-semibold">${Number(product.basePrice ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Discount</p>
                      <p className="font-semibold text-orange-600">{Number(product.discountPercent ?? 0).toFixed(1)}%</p>
                      <p className="text-xs text-gray-600">${Number(product.discountAmount ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Selling Price</p>
                      <p className="font-semibold text-blue-600">${Number(product.sellingPrice ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Cost</p>
                      <p className="font-semibold">${Number(product.cost ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Margin</p>
                      <p className="font-semibold text-green-600">${Number(product.marginAmount ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Total Margin</p>
                      <p className="font-semibold text-green-700">${(product.totalMargin ?? 0).toLocaleString()}</p>
                    </div>
                  </div>

                  {/* Guardrail Violations */}
                  {product.violatedGuardrails && (product.violatedGuardrails ?? []).length > 0 && (
                    <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded">
                      <div className="flex items-start space-x-2">
                        <AlertCircle className="h-4 w-4 text-red-600 mt-0.5" />
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-red-900 mb-1">Guardrail Violations:</p>
                          <div className="flex flex-wrap gap-1">
                            {(product.violatedGuardrails ?? []).map((guardrail) => (
                              <span key={guardrail.id} className="px-2 py-0.5 bg-red-200 text-red-800 rounded text-xs font-semibold">
                                {guardrail.name} ({guardrail.action})
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Recommendation */}
                  {product.recommendedPrice && (
                    <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded flex items-start space-x-2">
                      <Lightbulb className="h-4 w-4 text-blue-600 mt-0.5" />
                      <div className="flex-1 text-xs">
                        <p className="font-semibold text-blue-900 mb-1">Optimization Recommendation:</p>
                        <p className="text-blue-800">
                          Adjust selling price to <span className="font-semibold">${Number(product.recommendedPrice ?? 0).toFixed(2)}</span> to achieve{' '}
                          <span className="font-semibold">{product.recommendedMargin?.toFixed(1)}% margin</span>
                          {' '}(+${((product.recommendedPrice || 0) * product.quantity - product.totalRevenue).toFixed(0)} revenue)
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
