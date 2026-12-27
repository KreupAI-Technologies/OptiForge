'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Copy, Trash2, Star, FileText, Calendar, Banknote, TrendingUp, Clock, CheckCircle, RefreshCw } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { crmService } from '@/services/crm.service';
import { compactMoney, sharedCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

interface ContractTemplate {
  id: string;
  name: string;
  description: string;
  category: 'service' | 'subscription' | 'license' | 'support' | 'maintenance' | 'custom';
  defaultDuration: number; // in months
  defaultValue: number;
  billingCycle: 'monthly' | 'quarterly' | 'annually' | 'one-time';
  autoRenew: boolean;
  renewalNoticeDays: number;
  paymentTerms: string;
  clauses: string[];
  usageCount: number;
  lastUsed?: string;
  createdDate: string;
  isFavorite: boolean;
  tags: string[];
  includesSLA: boolean;
  includesTermination: boolean;
  includesIPRights: boolean;
  includesConfidentiality: boolean; currency?: string;
}

export default function ContractTemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'service' | 'subscription' | 'license' | 'support' | 'maintenance' | 'custom'>('all');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [templateToDelete, setTemplateToDelete] = useState<ContractTemplate | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await crmService.contractTemplates.getAll();
        const rows = Array.isArray(data) ? data : [];
        if (!mounted) return;
        setTemplates(rows.map((t: any): ContractTemplate => ({
          id: String(t.id ?? ''),
          name: t.name ?? '',
          description: t.description ?? '',
          category: t.category ?? 'service',
          defaultDuration: t.defaultDuration ?? 0,
          defaultValue: t.defaultValue ?? 0,
          billingCycle: t.billingCycle ?? 'monthly',
          autoRenew: t.autoRenew ?? false,
          renewalNoticeDays: t.renewalNoticeDays ?? 0,
          paymentTerms: t.paymentTerms ?? '',
          clauses: Array.isArray(t.clauses) ? t.clauses : [],
          usageCount: t.usageCount ?? 0,
          lastUsed: t.lastUsed ?? undefined,
          createdDate: t.createdAt ?? '',
          isFavorite: t.isFavorite ?? false,
          tags: Array.isArray(t.tags) ? t.tags : [],
          includesSLA: t.includesSLA ?? false,
          includesTermination: t.includesTermination ?? false,
          includesIPRights: t.includesIPRights ?? false,
          includesConfidentiality: t.includesConfidentiality ?? false, currency: t.currency,
        })));
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message || 'Failed to load templates');
        setTemplates([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [reloadKey]);

  /** Stores a change, then reads the list again; a refusal is shown above the list. */
  const run = async (change: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await change();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'The change was not saved');
    }
  };

  const filteredTemplates = templates.filter(template => {
    const matchesSearch = (template.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (template.description ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (template.tags ?? []).some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory = filterCategory === 'all' || template.category === filterCategory;
    const matchesFavorites = !showFavoritesOnly || template.isFavorite;
    return matchesSearch && matchesCategory && matchesFavorites;
  });

  const stats = {
    totalTemplates: templates.length,
    favorites: templates.filter(t => t.isFavorite).length,
    totalUsage: templates.reduce((sum, t) => sum + (Number(t.usageCount) || 0), 0),
    avgValue: templates.length > 0 ? Math.round(templates.reduce((sum, t) => sum + (Number(t.defaultValue) || 0), 0) / (templates.length || 1)) : 0,
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'service': return 'bg-blue-100 text-blue-700';
      case 'subscription': return 'bg-purple-100 text-purple-700';
      case 'license': return 'bg-green-100 text-green-700';
      case 'support': return 'bg-orange-100 text-orange-700';
      case 'maintenance': return 'bg-teal-100 text-teal-700';
      case 'custom': return 'bg-pink-100 text-pink-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getBillingCycleColor = (cycle: string) => {
    switch (cycle) {
      case 'monthly': return 'bg-blue-50 text-blue-700';
      case 'quarterly': return 'bg-purple-50 text-purple-700';
      case 'annually': return 'bg-green-50 text-green-700';
      case 'one-time': return 'bg-gray-50 text-gray-700';
      default: return 'bg-gray-50 text-gray-700';
    }
  };

  const handleCreateTemplate = () => {
    router.push('/crm/contracts/templates/edit/new');
  };

  const handleUseTemplate = (template: ContractTemplate) => {
    router.push(`/crm/contracts/create?templateId=${template.id}`);
  };

  const handleViewTemplate = (template: ContractTemplate) => {
    router.push(`/crm/contracts/templates/view/${template.id}`);
  };

  const handleEditTemplate = (template: ContractTemplate) => {
    router.push(`/crm/contracts/templates/edit/${template.id}`);
  };

  const handleDeleteClick = (template: ContractTemplate) => {
    setTemplateToDelete(template);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!templateToDelete) return;
    const { id } = templateToDelete;
    setShowDeleteDialog(false);
    setTemplateToDelete(null);
    await run(() => crmService.contractTemplates.delete(id));
  };

  return (
    <div className="p-3">
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}
      {error && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>)}
      <div className="mb-3">
        <div className="flex justify-end mb-2">
          <Button
            onClick={handleCreateTemplate}
          >
            <Plus />
            Create Template
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <FileText className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalTemplates}</div>
            <div className="text-gray-600">Total Templates</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Star className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.favorites}</div>
            <div className="text-gray-600">Favorites</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <TrendingUp className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalUsage}</div>
            <div className="text-gray-600">Total Uses</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Banknote className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.avgValue) || 0, sharedCurrency(templates))}</div>
            <div className="text-gray-600">Avg Value</div>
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
                  placeholder="Search templates..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <ListSelect list="crm_contracts_category" keepEmpty
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Categories</option>
            </ListSelect>

            <button
              onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border ${
                showFavoritesOnly ? 'bg-yellow-50 border-yellow-300 text-yellow-700' : 'border-gray-300 text-gray-700'
              }`}
            >
              <Star className={`w-4 h-4 ${showFavoritesOnly ? 'fill-yellow-500' : ''}`} />
              Favorites
            </button>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {filteredTemplates.map((template) => (
          <div key={template.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            {/* Template Header */}
            <div className="bg-white p-3 border-b border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{template.name}</h3>
                    {template.isFavorite && (
                      <Star className="w-4 h-4 fill-yellow-500 text-yellow-500" />
                    )}
                  </div>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${getCategoryColor(template.category)}`}>
                    {template.category}
                  </span>
                </div>
              </div>
              <p className="text-sm text-gray-600">{template.description}</p>
            </div>

            {/* Template Details */}
            <div className="p-3">
              {/* Key Metrics */}
              <div className="grid grid-cols-2 gap-2 mb-2 pb-3 border-b border-gray-100">
                <div>
                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                    <Banknote className="w-3 h-3" />
                    <span>Default Value</span>
                  </div>
                  <div className="text-base font-semibold text-gray-900">
                    {compactMoney(Number(template.defaultValue) || 0, template.currency)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>Duration</span>
                  </div>
                  <div className="text-base font-semibold text-gray-900">
                    {template.defaultDuration} {template.defaultDuration === 1 ? 'month' : 'months'}
                  </div>
                </div>
              </div>

              {/* Contract Features */}
              <div className="space-y-2 mb-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Billing Cycle</span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium capitalize ${getBillingCycleColor(template.billingCycle)}`}>
                    {(template.billingCycle ?? '').replace('-', ' ')}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Auto-Renew</span>
                  <span className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                    template.autoRenew ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {template.autoRenew ? (
                      <>
                        <RefreshCw className="w-3 h-3" />
                        Yes
                      </>
                    ) : 'No'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Notice Period</span>
                  <span className="font-medium text-gray-900">
                    {template.renewalNoticeDays} days
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Payment Terms</span>
                  <span className="font-medium text-gray-900 text-xs">
                    {template.paymentTerms}
                  </span>
                </div>
              </div>

              {/* Included Clauses */}
              <div className="mb-2">
                <div className="text-xs font-medium text-gray-700 mb-2">Key Clauses ({(template.clauses ?? []).length}):</div>
                <div className="space-y-1">
                  {template.clauses.slice(0, 3).map((clause, index) => (
                    <div key={index} className="flex items-center gap-2 text-xs text-gray-600">
                      <CheckCircle className="w-3 h-3 text-green-600" />
                      {clause}
                    </div>
                  ))}
                  {(template.clauses ?? []).length > 3 && (
                    <div className="text-xs text-blue-600 font-medium">
                      +{(template.clauses ?? []).length - 3} more clauses
                    </div>
                  )}
                </div>
              </div>

              {/* Legal Features */}
              <div className="mb-2 pb-3 border-b border-gray-100">
                <div className="text-xs font-medium text-gray-700 mb-2">Legal Protections:</div>
                <div className="grid grid-cols-2 gap-2">
                  <div className={`flex items-center gap-1 text-xs ${template.includesSLA ? 'text-green-700' : 'text-gray-400'}`}>
                    <CheckCircle className="w-3 h-3" />
                    SLA
                  </div>
                  <div className={`flex items-center gap-1 text-xs ${template.includesTermination ? 'text-green-700' : 'text-gray-400'}`}>
                    <CheckCircle className="w-3 h-3" />
                    Termination
                  </div>
                  <div className={`flex items-center gap-1 text-xs ${template.includesIPRights ? 'text-green-700' : 'text-gray-400'}`}>
                    <CheckCircle className="w-3 h-3" />
                    IP Rights
                  </div>
                  <div className={`flex items-center gap-1 text-xs ${template.includesConfidentiality ? 'text-green-700' : 'text-gray-400'}`}>
                    <CheckCircle className="w-3 h-3" />
                    NDA
                  </div>
                </div>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-1 mb-2">
                {(template.tags ?? []).map((tag, index) => (
                  <span key={index} className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs">
                    {tag}
                  </span>
                ))}
              </div>

              {/* Usage Stats */}
              <div className="grid grid-cols-2 gap-2 mb-2 pt-3 border-t border-gray-100">
                <div>
                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                    <TrendingUp className="w-3 h-3" />
                    <span>Times Used</span>
                  </div>
                  <div className="text-base font-semibold text-gray-900">{template.usageCount}</div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                    <Clock className="w-3 h-3" />
                    <span>Last Used</span>
                  </div>
                  <div className="text-sm text-gray-900">
                    {template.lastUsed ? dateText(template.lastUsed) : 'Never'}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <Button
                  onClick={() => handleUseTemplate(template)}
                  className="flex-1"
                  title="Use this template to create a new contract"
                >
                  <Copy />
                  Use Template
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleViewTemplate(template)}
                  title="View template details"
                >
                  <Eye />
                  <span>View</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleEditTemplate(template)}
                  title="Edit template"
                >
                  <Edit />
                  <span>Edit</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleDeleteClick(template)}
                  title="Delete template"
                >
                  <Trash2 />
                  <span className="text-red-600">Delete</span>
                </Button>
              </div>

              <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
                Created: {dateText(template.createdDate)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <div className="text-center py-6">
          <FileText className="w-5 h-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-medium text-gray-900 mb-2">No templates found</h3>
          <p className="text-gray-600">Try adjusting your search or filters</p>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => {
          setShowDeleteDialog(false);
          setTemplateToDelete(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Contract Template"
        message={
          templateToDelete
            ? `Are you sure you want to delete "${templateToDelete.name}"? This template has been used ${templateToDelete.usageCount} time${templateToDelete.usageCount !== 1 ? 's' : ''}. This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
