'use client';

import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog';

const TEMPLATE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'category', label: 'Category', type: 'select', required: true, options: ['standard', 'custom', 'recurring', 'project', 'service'] },
  { key: 'validityDays', label: 'Validity (days)', type: 'number', min: 1 },
  { key: 'discount', label: 'Default discount %', type: 'number', min: 0 },
  { key: 'items', label: 'Typical line items', type: 'number', min: 0 },
  { key: 'estimatedValue', label: 'Typical value', type: 'number', min: 0 },
  { key: 'includesTax', label: 'Prices include tax', type: 'checkbox' },
  { key: 'isFavorite', label: 'Favorite', type: 'checkbox' },
  { key: 'tags', label: 'Tags', type: 'tags', wide: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'termsPreview', label: 'Terms and conditions', type: 'textarea' },
];
import { Plus, Search, Eye, Edit, Copy, Trash2, Star, FileText, DollarSign, Clock, TrendingUp } from 'lucide-react';

interface QuoteTemplate {
  id: string;
  name: string;
  description: string;
  category: 'standard' | 'custom' | 'recurring' | 'project' | 'service';
  items: number;
  estimatedValue: number;
  validityDays: number;
  usageCount: number;
  lastUsed?: string;
  createdDate: string;
  isFavorite: boolean;
  tags: string[];
  discount: number;
  includesTax: boolean;
  termsPreview: string;
}


export default function QuoteTemplatesPage() {
  const [templates, setTemplates] = useState<QuoteTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'standard' | 'custom' | 'recurring' | 'project' | 'service'>('all');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<{ mode: 'edit' | 'view'; template?: QuoteTemplate } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const saveTemplate = async (values: Record<string, any>) => {
    if (dialog?.template) await crmService.quoteTemplates.update(dialog.template.id, values);
    else await crmService.quoteTemplates.create(values);
    setDialog(null);
    setReloadKey((k) => k + 1);
  };

  const deleteTemplate = async (t: QuoteTemplate) => {
    if (!window.confirm(`Delete template "${t.name}"?`)) return;
    setBusyId(t.id);
    setError(null);
    try {
      await crmService.quoteTemplates.delete(t.id);
      setReloadKey((k) => k + 1);
    } catch (e: any) {
      setError(e?.message || 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await crmService.quoteTemplates.getAll();
        const rows = Array.isArray(data) ? data : [];
        if (!mounted) return;
        setTemplates(
          rows.map((t: any): QuoteTemplate => ({
            id: String(t.id),
            name: t.name ?? '',
            description: t.description ?? '',
            category: t.category ?? 'standard',
            items: Number(t.items ?? 0),
            estimatedValue: Number(t.estimatedValue ?? 0),
            validityDays: Number(t.validityDays ?? 0),
            usageCount: Number(t.usageCount ?? 0),
            lastUsed: t.lastUsed ?? undefined,
            createdDate: t.createdAt ?? t.createdDate ?? '',
            isFavorite: Boolean(t.isFavorite),
            tags: Array.isArray(t.tags) ? t.tags : [],
            discount: Number(t.discount ?? 0),
            includesTax: Boolean(t.includesTax),
            termsPreview: t.termsPreview ?? '',
          })),
        );
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message || 'Failed to load quote templates');
        setTemplates([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [reloadKey]);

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
    avgValue: templates.length
      ? Math.round(templates.reduce((sum, t) => sum + (Number(t.estimatedValue) || 0), 0) / (templates.length || 1))
      : 0,
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'standard': return 'bg-blue-100 text-blue-700';
      case 'custom': return 'bg-purple-100 text-purple-700';
      case 'recurring': return 'bg-green-100 text-green-700';
      case 'project': return 'bg-orange-100 text-orange-700';
      case 'service': return 'bg-teal-100 text-teal-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="w-full h-full px-3 py-2 ">
      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {loading && <div className="mb-3 text-sm text-gray-500">Loading templates…</div>}
      {dialog && (
        <RecordFormDialog
          title={dialog.template ? (dialog.mode === 'view' ? dialog.template.name : 'Edit quote template') : 'New quote template'}
          fields={TEMPLATE_FIELDS}
          initial={dialog.template}
          mode={dialog.mode}
          wide
          onClose={() => setDialog(null)}
          onSave={saveTemplate}
        />
      )}
      <div className="mb-8">
        <div className="flex justify-end mb-3">
          <button onClick={() => setDialog({ mode: 'edit' })} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            <Plus className="w-4 h-4" />
            Create Template
          </button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-8">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg p-3 text-white">
            <FileText className="w-8 h-8 opacity-80 mb-2" />
            <div className="text-3xl font-bold mb-1">{stats.totalTemplates}</div>
            <div className="text-blue-100">Total Templates</div>
          </div>

          <div className="bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg p-3 text-white">
            <Star className="w-8 h-8 opacity-80 mb-2" />
            <div className="text-3xl font-bold mb-1">{stats.favorites}</div>
            <div className="text-yellow-100">Favorites</div>
          </div>

          <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-lg p-3 text-white">
            <TrendingUp className="w-8 h-8 opacity-80 mb-2" />
            <div className="text-3xl font-bold mb-1">{stats.totalUsage}</div>
            <div className="text-purple-100">Total Uses</div>
          </div>

          <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-lg p-3 text-white">
            <DollarSign className="w-8 h-8 opacity-80 mb-2" />
            <div className="text-3xl font-bold mb-1">${((Number(stats.avgValue) || 0) / 1000).toFixed(0)}K</div>
            <div className="text-green-100">Avg Value</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="flex gap-2 items-center">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Search templates..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as any)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Categories</option>
              <option value="standard">Standard</option>
              <option value="custom">Custom</option>
              <option value="recurring">Recurring</option>
              <option value="project">Project</option>
              <option value="service">Service</option>
            </select>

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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredTemplates.map((template) => (
          <div key={template.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow">
            {/* Template Header */}
            <div className="bg-gradient-to-br from-gray-50 to-gray-100 p-3 border-b border-gray-200">
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-lg font-semibold text-gray-900">{template.name}</h3>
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
            <div className="p-6">
              {/* Key Metrics */}
              <div className="grid grid-cols-2 gap-2 mb-2 pb-4 border-b border-gray-100">
                <div>
                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                    <DollarSign className="w-3 h-3" />
                    <span>Est. Value</span>
                  </div>
                  <div className="text-lg font-bold text-gray-900">
                    ${((Number(template.estimatedValue) || 0) / 1000).toFixed(0)}K
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                    <FileText className="w-3 h-3" />
                    <span>Line Items</span>
                  </div>
                  <div className="text-lg font-bold text-gray-900">{template.items}</div>
                </div>
              </div>

              {/* Additional Info */}
              <div className="space-y-3 mb-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Validity Period</span>
                  <span className="font-medium text-gray-900 flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    {template.validityDays} days
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Default Discount</span>
                  <span className="font-medium text-gray-900">
                    {template.discount > 0 ? `${template.discount}%` : 'None'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Includes Tax</span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                    template.includesTax ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {template.includesTax ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>

              {/* Terms Preview */}
              <div className="mb-2">
                <div className="text-xs text-gray-500 mb-1">Terms Preview:</div>
                <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded border border-gray-200 line-clamp-2">
                  {template.termsPreview}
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
              <div className="grid grid-cols-2 gap-2 mb-2 pt-4 border-t border-gray-100">
                <div>
                  <div className="text-xs text-gray-600 mb-1">Times Used</div>
                  <div className="text-lg font-bold text-gray-900">{template.usageCount}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-600 mb-1">Last Used</div>
                  <div className="text-sm text-gray-900">
                    {template.lastUsed ? dateText(template.lastUsed) : 'Never'}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <button onClick={() => router.push(`/crm/quotes/create?template=${encodeURIComponent(template.id)}`)} className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
                  <Copy className="w-4 h-4" />
                  Use Template
                </button>
                <button onClick={() => setDialog({ mode: 'view', template })} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                  <Eye className="w-4 h-4 text-gray-600" />
                  <span className="text-gray-700">View</span>
                </button>
                <button onClick={() => setDialog({ mode: 'edit', template })} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                  <Edit className="w-4 h-4 text-gray-600" />
                  <span className="text-gray-700">Edit</span>
                </button>
                <button onClick={() => deleteTemplate(template)} disabled={busyId === template.id} className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 rounded-lg hover:bg-red-50 text-sm">
                  <Trash2 className="w-4 h-4 text-red-600" />
                  <span className="text-red-600">Delete</span>
                </button>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-100 text-xs text-gray-500">
                Created: {dateText(template.createdDate)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTemplates.length === 0 && (
        <div className="text-center py-12">
          <FileText className="w-16 h-16 text-gray-400 mb-2" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No templates found</h3>
          <p className="text-gray-600">Try adjusting your search or filters</p>
        </div>
      )}
    </div>
  );
}
