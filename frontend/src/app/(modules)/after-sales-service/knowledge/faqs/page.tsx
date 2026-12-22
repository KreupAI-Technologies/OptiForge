'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  HelpCircle,
  Search,
  Plus,
  ThumbsUp,
  ThumbsDown,
  Eye,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  AlertCircle,
  Edit,
  Trash2,
  Send,
  Undo2,
} from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import {
  AfterSalesKnowledgeService,
  KbFaq,
  apiErrorMessage,
} from '@/services/after-sales-knowledge.service';

const CATEGORIES = ['General', 'Warranty', 'Troubleshooting', 'Maintenance', 'Safety', 'Billing', 'Installation', 'Optimization'];

interface FaqForm {
  question: string;
  answer: string;
  category: string;
  featured: boolean;
  publish: boolean;
}

const EMPTY_FORM: FaqForm = { question: '', answer: '', category: 'General', featured: false, publish: true };

export default function FAQsPage() {
  const { toast } = useToast();
  const [faqs, setFaqs] = useState<KbFaq[]>([]);
  const [myVotes, setMyVotes] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive'>('active');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'helpful' | 'views' | 'recent'>('helpful');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<KbFaq | null>(null);
  const [form, setForm] = useState<FaqForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [rows, votes] = await Promise.all([
        AfterSalesKnowledgeService.listFaqs(),
        AfterSalesKnowledgeService.myFaqVotes().catch(() => ({})),
      ]);
      setFaqs(rows);
      setMyVotes(votes);
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Failed to load FAQs'));
      setFaqs([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const replace = (row: KbFaq) => setFaqs((prev) => prev.map((f) => (f.id === row.id ? { ...f, ...row } : f)));

  const filteredFAQs = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const filtered = faqs.filter((faq) => {
      const matchesSearch = (faq.question ?? '').toLowerCase().includes(term) || (faq.answer ?? '').toLowerCase().includes(term);
      const matchesCategory = selectedCategory === 'all' || faq.category === selectedCategory;
      return matchesSearch && matchesCategory && faq.status === statusFilter;
    });
    if (sortBy === 'helpful') filtered.sort((a, b) => b.helpful - a.helpful);
    else if (sortBy === 'views') filtered.sort((a, b) => b.views - a.views);
    else filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return filtered;
  }, [faqs, searchTerm, selectedCategory, sortBy, statusFilter]);

  const stats = {
    total: faqs.length,
    active: faqs.filter((f) => f.status === 'active').length,
    drafts: faqs.filter((f) => f.status === 'inactive').length,
    totalViews: faqs.reduce((sum, f) => sum + (f.views ?? 0), 0),
  };

  const categoryOptions = useMemo(
    () => Array.from(new Set([...CATEGORIES, ...faqs.map((f) => f.category)])).sort(),
    [faqs],
  );

  const toggle = async (faq: KbFaq) => {
    if (expandedId === faq.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(faq.id);
    try {
      replace(await AfterSalesKnowledgeService.viewFaq(faq.id));
    } catch {
      /* a missed view count is not worth interrupting the reader */
    }
  };

  const handleVote = async (faq: KbFaq, helpful: boolean) => {
    setBusyId(faq.id);
    try {
      const res = await AfterSalesKnowledgeService.voteFaq(faq.id, helpful);
      replace({ ...faq, helpful: res.helpful, unhelpful: res.unhelpful });
      setMyVotes((prev) => ({ ...prev, [faq.id]: res.myVote }));
    } catch (err) {
      toast({ title: 'Vote not recorded', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handlePublish = async (faq: KbFaq) => {
    setBusyId(faq.id);
    try {
      const row =
        faq.status === 'active'
          ? await AfterSalesKnowledgeService.unpublishFaq(faq.id)
          : await AfterSalesKnowledgeService.publishFaq(faq.id);
      replace(row);
      toast({ title: row.status === 'active' ? 'FAQ published' : 'FAQ moved to drafts' });
    } catch (err) {
      toast({ title: 'Could not change the FAQ', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (faq: KbFaq) => {
    if (!window.confirm(`Remove the FAQ "${faq.question}"? Readers will no longer see it.`)) return;
    setBusyId(faq.id);
    try {
      await AfterSalesKnowledgeService.archiveFaq(faq.id);
      setFaqs((prev) => prev.filter((f) => f.id !== faq.id));
      toast({ title: 'FAQ removed' });
    } catch (err) {
      toast({ title: 'Could not remove the FAQ', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (faq: KbFaq) => {
    setEditing(faq);
    setForm({
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      featured: faq.featured,
      publish: faq.status === 'active',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((form.question ?? '').trim().length < 5) {
      setFormError('The question needs at least 5 characters.');
      return;
    }
    if (!form.answer.trim()) {
      setFormError('Write the answer.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const body = {
        question: (form.question ?? '').trim(),
        answer: (form.answer ?? '').trim(),
        category: form.category,
        featured: form.featured,
      };
      if (editing) {
        replace(await AfterSalesKnowledgeService.updateFaq(editing.id, body));
        toast({ title: 'FAQ updated' });
      } else {
        const row = await AfterSalesKnowledgeService.createFaq({
          ...body,
          status: form.publish ? 'active' : 'inactive',
        });
        setFaqs((prev) => [row, ...prev]);
        setStatusFilter(row.status);
        toast({ title: form.publish ? 'FAQ published' : 'FAQ saved as draft' });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Could not save the FAQ'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <HelpCircle className="h-8 w-8 text-emerald-600" />
            Frequently Asked Questions
          </h1>
          <p className="text-gray-600 mt-1">Browse common questions and answers</p>
        </div>
        <button
          onClick={openCreate}
          className="bg-emerald-600 text-white px-3 py-2 rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 shadow-md"
        >
          <Plus className="h-5 w-5" />
          Add FAQ
        </button>
      </div>

      {isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading FAQs…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </span>
          <button onClick={load} className="font-medium underline">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
        <StatCard label="Total FAQs" value={stats.total} icon={<HelpCircle className="h-6 w-6 text-blue-600" />} tone="bg-blue-100" />
        <StatCard label="Published" value={stats.active} icon={<Eye className="h-6 w-6 text-green-600" />} tone="bg-green-100" />
        <StatCard label="Drafts" value={stats.drafts} icon={<TrendingUp className="h-6 w-6 text-purple-600" />} tone="bg-purple-100" />
        <StatCard label="Total Views" value={(stats.totalViews ?? 0).toLocaleString()} icon={<Eye className="h-6 w-6 text-orange-600" />} tone="bg-orange-100" />
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 shadow-sm">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 bg-gray-50 px-4 py-2 rounded-lg border border-gray-200">
            <Search className="h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search FAQs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 bg-transparent outline-none text-gray-900 placeholder-gray-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Category</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="all">All Categories</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'active' | 'inactive')}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="active">Published</option>
                <option value="inactive">Drafts</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'helpful' | 'views' | 'recent')}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="helpful">Most Helpful</option>
                <option value="views">Most Viewed</option>
                <option value="recent">Recently Added</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {filteredFAQs.map((faq) => {
          const vote = myVotes[faq.id];
          const busy = busyId === faq.id;
          return (
            <div key={faq.id} className="bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
              <button
                onClick={() => toggle(faq)}
                className="w-full px-3 py-2 flex items-start justify-between hover:bg-gray-50 transition-colors text-left"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-lg font-semibold text-gray-900">{faq.question}</h3>
                    {faq.featured && (
                      <span className="bg-purple-100 text-purple-700 text-xs font-medium px-2 py-1 rounded">Featured</span>
                    )}
                    {faq.status === 'inactive' && (
                      <span className="bg-yellow-100 text-yellow-700 text-xs font-medium px-2 py-1 rounded">Draft</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-medium">{faq.category}</span>
                    <div className="flex items-center gap-1">
                      <Eye className="h-4 w-4" />
                      {faq.views} views
                    </div>
                  </div>
                </div>
                <div className="ml-6">
                  {expandedId === faq.id ? (
                    <ChevronUp className="h-6 w-6 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-6 w-6 text-gray-400" />
                  )}
                </div>
              </button>

              {expandedId === faq.id && (
                <div className="px-3 py-2 bg-gray-50 border-t border-gray-200">
                  <p className="text-gray-700 mb-3 leading-relaxed whitespace-pre-line">{faq.answer}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-gray-200">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEdit(faq)}
                        disabled={busy}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-amber-100 text-amber-700 text-sm font-medium"
                      >
                        <Edit className="h-4 w-4" />
                        Edit
                      </button>
                      <button
                        onClick={() => handlePublish(faq)}
                        disabled={busy}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-blue-100 text-blue-700 text-sm font-medium"
                      >
                        {faq.status === 'active' ? <Undo2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                        {faq.status === 'active' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        onClick={() => handleArchive(faq)}
                        disabled={busy}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-red-100 text-red-600 text-sm font-medium"
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-gray-600">Was this helpful?</p>
                      <button
                        onClick={() => handleVote(faq, true)}
                        disabled={busy}
                        className={`flex items-center gap-1 px-3 py-2 rounded-lg transition-colors text-sm font-medium text-green-600 ${
                          vote === true ? 'bg-green-100' : 'hover:bg-green-100'
                        }`}
                      >
                        <ThumbsUp className="h-4 w-4" />
                        Yes ({faq.helpful})
                      </button>
                      <button
                        onClick={() => handleVote(faq, false)}
                        disabled={busy}
                        className={`flex items-center gap-1 px-3 py-2 rounded-lg transition-colors text-sm font-medium text-red-600 ${
                          vote === false ? 'bg-red-100' : 'hover:bg-red-100'
                        }`}
                      >
                        <ThumbsDown className="h-4 w-4" />
                        No ({faq.unhelpful})
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {!isLoading && !loadError && filteredFAQs.length === 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center shadow-sm">
            <HelpCircle className="h-12 w-12 text-gray-300 mx-auto mb-2" />
            <p className="text-gray-600 font-medium">No FAQs found</p>
            <p className="text-gray-500 text-sm">
              {faqs.length ? 'Try adjusting your search or filters' : 'Add the first FAQ to get started'}
            </p>
          </div>
        )}
      </div>

      <ModalWrapper
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit FAQ' : 'Add FAQ'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Question *</label>
            <input
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              maxLength={500}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Answer *</label>
            <textarea
              value={form.answer}
              onChange={(e) => setForm({ ...form, answer: e.target.value })}
              rows={6}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-end gap-2 text-sm text-gray-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                />
                Featured
              </label>
              {!editing && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.publish}
                    onChange={(e) => setForm({ ...form, publish: e.target.checked })}
                  />
                  Publish now
                </label>
              )}
            </div>
          </div>
          {formError && <p className="text-sm text-red-600">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={saving}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Save FAQ'}
            </button>
          </div>
        </form>
      </ModalWrapper>
    </div>
  );
}

function StatCard({ label, value, icon, tone }: { label: string; value: number | string; icon: React.ReactNode; tone: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{label}</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
        </div>
        <div className={`${tone} p-3 rounded-lg`}>{icon}</div>
      </div>
    </div>
  );
}
