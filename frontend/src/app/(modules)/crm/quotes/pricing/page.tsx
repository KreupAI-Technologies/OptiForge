'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Edit, Trash2, ToggleLeft, ToggleRight, Percent, Banknote, Users, Package, Calendar, TrendingUp, AlertCircle, CheckCircle } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { crmService } from '@/services/crm.service';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

interface PricingRule {
  id: string;
  name: string;
  description: string;
  ruleType: 'volume' | 'customer' | 'product' | 'seasonal' | 'bundle' | 'time-limited';
  discountType: 'percentage' | 'fixed' | 'tiered';
  discountValue: number;
  conditions: string[];
  priority: number;
  isActive: boolean;
  applicableProducts: string[];
  applicableCustomers: string[];
  validFrom: string;
  validUntil?: string;
  usageCount: number;
  totalSavings: number;
  createdDate: string; currency?: string;
}

export default function PricingRulesPage() {
  const router = useRouter();
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await crmService.pricingRules.getAll()) as any[];
        const mapped: PricingRule[] = (Array.isArray(raw) ? raw : []).map((r: any) => ({
          id: String(r.id ?? ''),
          name: r.name ?? r.ruleName ?? '',
          description: r.description ?? '',
          ruleType: r.ruleType ?? 'volume',
          discountType: r.discountType ?? 'percentage',
          discountValue: Number(r.discountValue ?? 0),
          conditions: Array.isArray(r.conditions) ? r.conditions : [],
          priority: Number(r.priority ?? 0),
          isActive: r.isActive ?? true,
          applicableProducts: Array.isArray(r.applicableProducts) ? r.applicableProducts : [],
          applicableCustomers: Array.isArray(r.applicableCustomers) ? r.applicableCustomers : [],
          validFrom: r.validFrom ?? '',
          validUntil: r.validUntil ?? undefined,
          usageCount: Number(r.usageCount ?? 0),
          totalSavings: Number(r.totalSavings ?? 0),
          createdDate: r.createdDate ?? r.createdAt ?? '', currency: r.currency,
        }));
        if (!cancelled) setRules(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load pricing rules');
          setRules([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'volume' | 'customer' | 'product' | 'seasonal' | 'bundle' | 'time-limited'>('all');
  const [showActiveOnly, setShowActiveOnly] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<PricingRule | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const handleCreateRule = () => {
    router.push('/crm/quotes/pricing/create');
  };

  const handleToggleRule = async (rule: PricingRule) => {
    const nextActive = !rule.isActive;
    setRules(rules.map(r =>
      r.id === rule.id ? { ...r, isActive: nextActive } : r
    ));
    try {
      await crmService.pricingRules.update(rule.id, { isActive: nextActive });
    } catch {
      /* revert on failure */
      setRules(prev => prev.map(r => (r.id === rule.id ? { ...r, isActive: rule.isActive } : r)));
    }
  };

  const handleEditRule = (rule: PricingRule) => {
    router.push(`/crm/quotes/pricing/edit/${rule.id}`);
  };

  const handleDeleteRule = (rule: PricingRule) => {
    setRuleToDelete(rule);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!ruleToDelete) return;
    const id = ruleToDelete.id;
    try {
      await crmService.pricingRules.delete(id);
    } catch {
      /* ignore API error; still remove from local list */
    } finally {
      setRules(rules.filter(r => r.id !== id));
      setRuleToDelete(null);
      setShowDeleteDialog(false);
    }
  };

  const filteredRules = rules.filter(rule => {
    const matchesSearch = (rule.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (rule.description ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (rule.conditions ?? []).some(c => c.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesType = filterType === 'all' || rule.ruleType === filterType;
    const matchesActive = !showActiveOnly || rule.isActive;
    return matchesSearch && matchesType && matchesActive;
  });

  const stats = {
    totalRules: rules.length,
    activeRules: rules.filter(r => r.isActive).length,
    totalSavings: rules.reduce((sum, r) => sum + (Number(r.totalSavings) || 0), 0),
    totalUsage: rules.reduce((sum, r) => sum + (Number(r.usageCount) || 0), 0),
  };

  const getRuleTypeColor = (type: string) => {
    switch (type) {
      case 'volume': return 'bg-blue-100 text-blue-700';
      case 'customer': return 'bg-purple-100 text-purple-700';
      case 'product': return 'bg-green-100 text-green-700';
      case 'seasonal': return 'bg-orange-100 text-orange-700';
      case 'bundle': return 'bg-pink-100 text-pink-700';
      case 'time-limited': return 'bg-teal-100 text-teal-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getRuleTypeIcon = (type: string) => {
    switch (type) {
      case 'volume': return <TrendingUp className="w-4 h-4" />;
      case 'customer': return <Users className="w-4 h-4" />;
      case 'product': return <Package className="w-4 h-4" />;
      case 'seasonal': return <Calendar className="w-4 h-4" />;
      case 'bundle': return <Package className="w-4 h-4" />;
      case 'time-limited': return <Calendar className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading pricing rules…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      <div className="mb-3">
        <div className="flex justify-end mb-2">
          <Button
            onClick={handleCreateRule}
          >
            <Plus />
            Create Rule
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <AlertCircle className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalRules}</div>
            <div className="text-gray-600">Total Rules</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <CheckCircle className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.activeRules}</div>
            <div className="text-gray-600">Active Rules</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Banknote className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.totalSavings) || 0, sharedCurrency(rules))}</div>
            <div className="text-gray-600">Total Savings</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <TrendingUp className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalUsage}</div>
            <div className="text-gray-600">Times Applied</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="flex gap-2 items-center">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search pricing rules..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Types</option>
              <option value="volume">Volume</option>
              <option value="customer">Customer</option>
              <option value="product">Product</option>
              <option value="seasonal">Seasonal</option>
              <option value="bundle">Bundle</option>
              <option value="time-limited">Time Limited</option>
            </select>

            <button
              onClick={() => setShowActiveOnly(!showActiveOnly)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border ${
                showActiveOnly ? 'bg-green-50 border-green-300 text-green-700' : 'border-gray-300 text-gray-700'
              }`}
            >
              <CheckCircle className={`w-4 h-4 ${showActiveOnly ? 'fill-green-500' : ''}`} />
              Active Only
            </button>
          </div>
        </div>
      </div>

      {/* Rules List */}
      <div className="space-y-2">
        {filteredRules.map((rule) => (
          <div key={rule.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{rule.name}</h3>
                  <span className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${getRuleTypeColor(rule.ruleType)}`}>
                    {getRuleTypeIcon(rule.ruleType)}
                    {rule.ruleType}
                  </span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    rule.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {rule.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium">
                    Priority: {rule.priority}
                  </span>
                </div>
                <p className="text-gray-600 text-sm">{rule.description}</p>
              </div>

              <div className="flex items-center gap-2">
                {rule.isActive ? (
                  <Button
                    variant="ghost"
                    onClick={() => handleToggleRule(rule)}
                  >
                    <ToggleRight />
                    <span>Disable</span>
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    onClick={() => handleToggleRule(rule)}
                  >
                    <ToggleLeft />
                    <span>Enable</span>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => handleEditRule(rule)}
                >
                  <Edit />
                  <span>Edit</span>
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => handleDeleteRule(rule)}
                  className="text-red-700"
                >
                  <Trash2 />
                  <span>Delete</span>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
              {/* Discount Details */}
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 text-gray-600 mb-1">
                  {rule.discountType === 'percentage' ? (
                    <Percent className="h-4 w-4 text-gray-400" />
                  ) : (
                    <Banknote className="h-4 w-4 text-gray-400" />
                  )}
                  <span className="text-xs font-medium">Discount</span>
                </div>
                <div className="text-xl font-semibold text-gray-900">
                  {rule.discountType === 'percentage' ? `${rule.discountValue}%` : `${currencySign(rule.currency)}${rule.discountValue}`}
                </div>
                <div className="text-xs text-gray-600 mt-1 capitalize">{rule.discountType}</div>
              </div>

              {/* Usage Stats */}
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 text-gray-600 mb-1">
                  <TrendingUp className="h-4 w-4 text-gray-400" />
                  <span className="text-xs font-medium">Usage</span>
                </div>
                <div className="text-xl font-semibold text-gray-900">{rule.usageCount}</div>
                <div className="text-xs text-gray-600 mt-1">Times Applied</div>
              </div>

              {/* Total Savings */}
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 text-gray-600 mb-1">
                  <Banknote className="h-4 w-4 text-gray-400" />
                  <span className="text-xs font-medium">Savings</span>
                </div>
                <div className="text-xl font-semibold text-gray-900">
                  {compactMoney(Number(rule.totalSavings) || 0, rule.currency)}
                </div>
                <div className="text-xs text-gray-600 mt-1">Customer Savings</div>
              </div>

              {/* Validity Period */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <div className="flex items-center gap-2 text-orange-700 mb-1">
                  <Calendar className="w-4 h-4" />
                  <span className="text-xs font-medium">Valid From</span>
                </div>
                <div className="text-base font-semibold text-orange-900">
                  {dateText(rule.validFrom, 'en-GB', { month: 'short', day: 'numeric' })}
                </div>
                <div className="text-xs text-orange-700 mt-1">
                  {rule.validUntil ? `Until ${dateText(rule.validUntil, 'en-GB', { month: 'short', day: 'numeric' })}` : 'No End Date'}
                </div>
              </div>
            </div>

            {/* Conditions */}
            <div className="mb-2">
              <div className="text-xs font-medium text-gray-700 mb-2">Conditions:</div>
              <div className="flex flex-wrap gap-2">
                {(rule.conditions ?? []).map((condition, index) => (
                  <span key={index} className="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">
                    {condition}
                  </span>
                ))}
              </div>
            </div>

            {/* Applicability */}
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-gray-100">
              <div>
                <div className="text-xs font-medium text-gray-700 mb-2 flex items-center gap-1">
                  <Package className="w-3 h-3" />
                  Applicable Products:
                </div>
                <div className="flex flex-wrap gap-1">
                  {(rule.applicableProducts ?? []).map((product, index) => (
                    <span key={index} className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs">
                      {product}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-gray-700 mb-2 flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  Applicable Customers:
                </div>
                <div className="flex flex-wrap gap-1">
                  {(rule.applicableCustomers ?? []).map((customer, index) => (
                    <span key={index} className="px-2 py-1 bg-purple-50 text-purple-700 rounded text-xs">
                      {customer}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
              Created: {dateText(rule.createdDate)}
            </div>
          </div>
        ))}
      </div>

      {filteredRules.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <AlertCircle className="w-5 h-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-medium text-gray-900 mb-2">No pricing rules found</h3>
          <p className="text-gray-600">Try adjusting your search or filters</p>
        </div>
      )}

      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={confirmDelete}
        title="Delete Pricing Rule"
        message={`Are you sure you want to delete "${ruleToDelete?.name}"? This action cannot be undone.`}
        variant="danger"
        confirmLabel="Delete"
      />
    </div>
  );
}
