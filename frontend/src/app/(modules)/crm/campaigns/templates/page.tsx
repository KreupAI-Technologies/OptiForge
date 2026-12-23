'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Copy, Plus, Search, Eye, Edit, Trash2, Star, Download, Send, Image, FileText, Layout, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog';

const TEMPLATE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'category', label: 'Category', type: 'select', required: true, options: ['promotional', 'newsletter', 'transactional', 'event', 'announcement', 'nurture'] },
  { key: 'subject', label: 'Subject line', wide: true },
  { key: 'previewText', label: 'Preview text', wide: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'contentPreview', label: 'Content', type: 'textarea' },
  { key: 'tags', label: 'Tags', type: 'tags' },
  { key: 'isFavorite', label: 'Favorite', type: 'checkbox' },
];

interface EmailTemplate {
  id: string;
  name: string;
  category: 'promotional' | 'newsletter' | 'transactional' | 'event' | 'announcement' | 'nurture';
  description: string;
  subject: string;
  previewText: string;
  thumbnail: string;
  usageCount: number;
  lastUsed?: string;
  createdDate: string;
  isFavorite: boolean;
  tags: string[];
  contentPreview: string;
}

export default function CampaignTemplatesPage() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'promotional' | 'newsletter' | 'transactional' | 'event' | 'announcement' | 'nurture'>('all');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<{ mode: 'edit' | 'view'; template?: EmailTemplate } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      setReloadKey((k) => k + 1);
    } catch (e: any) {
      setError(e?.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const saveTemplate = async (values: Record<string, any>) => {
    if (dialog?.template) await crmService.campaignTemplates.update(dialog.template.id, values);
    else await crmService.campaignTemplates.create(values);
    setDialog(null);
    setReloadKey((k) => k + 1);
  };

  const copyTemplate = (t: EmailTemplate) =>
    act(t.id, () =>
      crmService.campaignTemplates.create({
        name: `Copy of ${t.name}`,
        category: t.category,
        description: t.description || null,
        subject: t.subject || null,
        previewText: t.previewText || null,
        contentPreview: t.contentPreview || null,
        tags: t.tags,
        isFavorite: false,
      }),
    );

  const deleteTemplate = (t: EmailTemplate) => {
    if (!window.confirm(`Delete template "${t.name}"?`)) return;
    act(t.id, () => crmService.campaignTemplates.delete(t.id));
  };

  // "Use" starts a draft email campaign from the template and opens it for editing.
  const useTemplate = async (t: EmailTemplate) => {
    setBusyId(t.id);
    setError(null);
    try {
      const campaign = await crmService.campaignTemplates.use(t.id);
      router.push(`/crm/campaigns/email/edit/${campaign.id}`);
    } catch (e: any) {
      setError(e?.message || 'Could not start a campaign from this template');
      setBusyId(null);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await crmService.campaignTemplates.getAll();
        const rows = Array.isArray(data) ? data : [];
        if (!mounted) return;
        setTemplates(rows.map((t: any): EmailTemplate => ({
          id: String(t.id ?? ''),
          name: t.name ?? '',
          category: t.category ?? 'promotional',
          description: t.description ?? '',
          subject: t.subject ?? '',
          previewText: t.previewText ?? '',
          thumbnail: t.thumbnail ?? '',
          usageCount: t.usageCount ?? 0,
          lastUsed: t.lastUsed ?? undefined,
          createdDate: t.createdAt ?? '',
          isFavorite: t.isFavorite ?? false,
          tags: Array.isArray(t.tags) ? t.tags : [],
          contentPreview: t.contentPreview ?? '',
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
    avgUsage: templates.length > 0 ? Math.round(templates.reduce((sum, t) => sum + (Number(t.usageCount) || 0), 0) / (templates.length || 1)) : 0,
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'promotional': return 'bg-orange-100 text-orange-700';
      case 'newsletter': return 'bg-blue-100 text-blue-700';
      case 'transactional': return 'bg-green-100 text-green-700';
      case 'event': return 'bg-purple-100 text-purple-700';
      case 'announcement': return 'bg-pink-100 text-pink-700';
      case 'nurture': return 'bg-teal-100 text-teal-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="p-3">
      {error && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>)}
      {loading && <div className="mb-2 text-sm text-gray-500">Loading templates…</div>}
      {dialog && (
        <RecordFormDialog
          title={dialog.template ? (dialog.mode === 'view' ? dialog.template.name : 'Edit template') : 'New campaign template'}
          fields={TEMPLATE_FIELDS}
          initial={dialog.template}
          mode={dialog.mode}
          wide
          onClose={() => setDialog(null)}
          onSave={saveTemplate}
        />
      )}
      <div className="mb-3">
        <div className="flex justify-end mb-2">
          <Button onClick={() => setDialog({ mode: 'edit' })}>
            <Plus />
            Create Template
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="bg-primary-600 rounded-lg p-3 text-white">
            <Layout className="w-5 h-5 opacity-80 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalTemplates}</div>
            <div className="text-blue-100">Total Templates</div>
          </div>

          <div className="bg-amber-600 rounded-lg p-3 text-white">
            <Star className="w-5 h-5 opacity-80 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.favorites}</div>
            <div className="text-yellow-100">Favorites</div>
          </div>

          <div className="bg-primary-600 rounded-lg p-3 text-white">
            <Send className="w-5 h-5 opacity-80 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalUsage}</div>
            <div className="text-purple-100">Total Uses</div>
          </div>

          <div className="bg-green-600 rounded-lg p-3 text-white">
            <Mail className="w-5 h-5 opacity-80 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.avgUsage}</div>
            <div className="text-green-100">Avg Uses</div>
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

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Categories</option>
              <option value="promotional">Promotional</option>
              <option value="newsletter">Newsletter</option>
              <option value="transactional">Transactional</option>
              <option value="event">Event</option>
              <option value="announcement">Announcement</option>
              <option value="nurture">Nurture</option>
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {filteredTemplates.map((template) => (
          <div key={template.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            {/* Template Preview */}
            <div className="bg-white p-3 flex items-center justify-center h-48 border-b border-gray-200">
              <div className="text-7xl">{template.thumbnail}</div>
            </div>

            {/* Template Info */}
            <div className="p-3">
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

              <p className="text-sm text-gray-600 mb-2">{template.description}</p>

              <div className="space-y-2 mb-2">
                <div>
                  <div className="text-xs text-gray-500 mb-1">Subject Line:</div>
                  <div className="text-sm font-medium text-gray-900">{template.subject}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Preview Text:</div>
                  <div className="text-sm text-gray-600 italic">{template.previewText}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">Content:</div>
                  <div className="text-xs text-gray-600">{template.contentPreview}</div>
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

              {/* Stats */}
              <div className="grid grid-cols-2 gap-2 mb-2 pt-3 border-t border-gray-100">
                <div>
                  <div className="text-xs text-gray-600 mb-1">Times Used</div>
                  <div className="text-base font-semibold text-gray-900">{template.usageCount}</div>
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
                <Button onClick={() => useTemplate(template)} disabled={busyId === template.id} className="flex-1">
                  <Send />
                  Use
                </Button>
                <Button variant="outline" onClick={() => setDialog({ mode: 'view', template })}>
                  <Eye />
                  <span>View</span>
                </Button>
                <Button variant="outline" onClick={() => setDialog({ mode: 'edit', template })}>
                  <Edit />
                  <span>Edit</span>
                </Button>
                <Button variant="outline" onClick={() => copyTemplate(template)} disabled={busyId === template.id}>
                  <Copy />
                  <span>Copy</span>
                </Button>
                <Button variant="outline" onClick={() => deleteTemplate(template)} disabled={busyId === template.id}>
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
    </div>
  );
}
