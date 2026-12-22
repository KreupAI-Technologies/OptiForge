'use client';

import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  FileText,
  Search,
  Eye,
  Edit,
  Trash2,
  Plus,
  Calendar,
  User,
  Tag,
  ThumbsUp,
  ThumbsDown,
  TrendingUp,
  Send,
  Undo2,
  AlertCircle,
} from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import {
  ARTICLE_CATEGORIES,
  AfterSalesKnowledgeService,
  ArticleCategory,
  KbArticle,
  apiErrorMessage,
} from '@/services/after-sales-knowledge.service';

interface ArticleForm {
  title: string;
  summary: string;
  content: string;
  category: ArticleCategory;
  tags: string;
  productModel: string;
  featured: boolean;
  publish: boolean;
}

const EMPTY_FORM: ArticleForm = {
  title: '',
  summary: '',
  content: '',
  category: 'Repair Guide',
  tags: '',
  productModel: '',
  featured: false,
  publish: false,
};

const readTime = (content: string) => Math.max(1, Math.round(content.split(/\s+/).filter(Boolean).length / 200));

export default function ArticlesPage() {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'published' | 'draft'>('published');
  const [sortBy, setSortBy] = useState<'recent' | 'views' | 'helpful'>('recent');
  const [articles, setArticles] = useState<KbArticle[]>([]);
  const [myVotes, setMyVotes] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [reading, setReading] = useState<KbArticle | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<KbArticle | null>(null);
  const [form, setForm] = useState<ArticleForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadArticles = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [rows, votes] = await Promise.all([
        AfterSalesKnowledgeService.listArticles(),
        AfterSalesKnowledgeService.myArticleVotes().catch(() => ({})),
      ]);
      setArticles(rows);
      setMyVotes(votes);
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Failed to load articles'));
      setArticles([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const replace = (row: KbArticle) =>
    setArticles((prev) => prev.map((a) => (a.id === row.id ? { ...a, ...row } : a)));

  const filteredArticles = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const filtered = articles.filter((a) => {
      const matchesSearch =
        (a.title ?? '').toLowerCase().includes(term) ||
        (a.summary ?? '').toLowerCase().includes(term) ||
        (a.content ?? '').toLowerCase().includes(term);
      const matchesCategory = selectedCategory === 'all' || a.category === selectedCategory;
      return matchesSearch && matchesCategory && a.status === selectedStatus;
    });
    if (sortBy === 'views') filtered.sort((a, b) => b.viewCount - a.viewCount);
    else if (sortBy === 'helpful') filtered.sort((a, b) => b.helpful - a.helpful);
    else filtered.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return filtered;
  }, [articles, searchTerm, selectedCategory, selectedStatus, sortBy]);

  const stats = {
    total: articles.length,
    published: articles.filter((a) => a.status === 'published').length,
    draft: articles.filter((a) => a.status === 'draft').length,
    featured: articles.filter((a) => a.featured).length,
  };

  const openArticle = async (article: KbArticle) => {
    setReading(article);
    try {
      const fresh = await AfterSalesKnowledgeService.readArticle(article.id);
      setReading(fresh);
      replace(fresh);
    } catch (err) {
      toast({ title: 'Could not open the article', description: apiErrorMessage(err), variant: 'destructive' });
    }
  };

  const handleVote = async (article: KbArticle, helpful: boolean) => {
    setBusyId(article.id);
    try {
      const res = await AfterSalesKnowledgeService.voteArticle(article.id, helpful);
      const next = { ...article, helpful: res.helpful, unhelpful: res.unhelpful };
      replace(next);
      setReading((r) => (r && r.id === article.id ? next : r));
      setMyVotes((prev) => ({ ...prev, [article.id]: res.myVote }));
    } catch (err) {
      toast({ title: 'Vote not recorded', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handlePublish = async (article: KbArticle) => {
    setBusyId(article.id);
    try {
      const row =
        article.status === 'published'
          ? await AfterSalesKnowledgeService.unpublishArticle(article.id)
          : await AfterSalesKnowledgeService.publishArticle(article.id);
      replace(row);
      toast({ title: row.status === 'published' ? 'Article published' : 'Article moved to drafts' });
    } catch (err) {
      toast({ title: 'Could not change the article', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (article: KbArticle) => {
    if (!window.confirm(`Archive "${article.title}"? It will no longer be listed.`)) return;
    setBusyId(article.id);
    try {
      await AfterSalesKnowledgeService.archiveArticle(article.id);
      setArticles((prev) => prev.filter((a) => a.id !== article.id));
      toast({ title: 'Article archived' });
    } catch (err) {
      toast({ title: 'Could not archive the article', description: apiErrorMessage(err), variant: 'destructive' });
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

  const openEdit = (article: KbArticle) => {
    setEditing(article);
    setForm({
      title: article.title,
      summary: article.summary ?? '',
      content: article.content,
      category: article.category,
      tags: (article.tags ?? []).join(', '),
      productModel: article.productModel ?? '',
      featured: article.featured,
      publish: article.status === 'published',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((form.title ?? '').trim().length < 3) {
      setFormError('The title needs at least 3 characters.');
      return;
    }
    if (!form.content.trim()) {
      setFormError('Write the article content.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const body = {
      title: (form.title ?? '').trim(),
      summary: (form.summary ?? '').trim() || undefined,
      content: form.content,
      category: form.category,
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      productModel: (form.productModel ?? '').trim() || undefined,
      featured: form.featured,
    };
    try {
      if (editing) {
        replace(await AfterSalesKnowledgeService.updateArticle(editing.id, body));
        toast({ title: 'Article updated' });
      } else {
        const row = await AfterSalesKnowledgeService.createArticle({
          ...body,
          status: form.publish ? 'published' : 'draft',
        });
        setArticles((prev) => [row, ...prev]);
        setSelectedStatus(row.status);
        toast({ title: row.status === 'published' ? 'Article published' : 'Article saved as draft' });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Could not save the article'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <FileText className="h-8 w-8 text-emerald-600" />
            Knowledge Base Articles
          </h1>
          <p className="text-gray-600 mt-1">Browse and manage service knowledge articles</p>
        </div>
        <button
          onClick={openCreate}
          className="bg-emerald-600 text-white px-3 py-2 rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 shadow-md"
        >
          <Plus className="h-5 w-5" />
          New Article
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
        <StatButton label="Total Articles" value={stats.total} hint="All live articles" onClick={() => { setSelectedCategory('all'); setSelectedStatus('published'); }} icon={<FileText className="h-6 w-6 text-blue-600" />} tone="bg-blue-100" />
        <StatButton label="Published" value={stats.published} hint="Click to filter" onClick={() => setSelectedStatus('published')} icon={<Tag className="h-6 w-6 text-green-600" />} tone="bg-green-100" />
        <StatButton label="Drafts" value={stats.draft} hint="Click to filter" onClick={() => setSelectedStatus('draft')} icon={<Edit className="h-6 w-6 text-yellow-600" />} tone="bg-yellow-100" />
        <StatButton label="Featured" value={stats.featured} hint="Pinned for readers" icon={<TrendingUp className="h-6 w-6 text-purple-600" />} tone="bg-purple-100" />
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 shadow-sm">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 bg-gray-50 px-4 py-2 rounded-lg border border-gray-200">
            <Search className="h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search articles by title or content..."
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
                {ARTICLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as 'published' | 'draft')}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'views' | 'helpful')}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="recent">Recently Updated</option>
                <option value="views">Most Viewed</option>
                <option value="helpful">Most Helpful</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {isLoading && (
          <div className="bg-white rounded-lg border border-gray-200 p-8 text-center text-gray-500 shadow-sm">Loading articles…</div>
        )}
        {loadError && !isLoading && (
          <div className="bg-white rounded-lg border border-red-200 p-8 text-center shadow-sm">
            <p className="text-red-700 font-medium mb-3 flex items-center justify-center gap-2">
              <AlertCircle className="h-4 w-4" />
              {loadError}
            </p>
            <button
              onClick={loadArticles}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700"
            >
              Retry
            </button>
          </div>
        )}
        {!isLoading &&
          !loadError &&
          filteredArticles.map((article) => (
            <div
              key={article.id}
              onClick={() => openArticle(article)}
              className="bg-white rounded-lg border-2 border-gray-200 p-3 shadow-sm hover:shadow-lg hover:border-emerald-500 transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-xl font-semibold text-gray-900">{article.title}</h3>
                    {article.featured && (
                      <span className="bg-purple-100 text-purple-700 text-xs font-medium px-2 py-1 rounded">Featured</span>
                    )}
                  </div>
                  <p className="text-gray-600 mb-2 line-clamp-2">{article.summary || article.content}</p>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 mb-2">
                    {article.author && (
                      <div className="flex items-center gap-1">
                        <User className="h-4 w-4" />
                        {article.author}
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      {dateText(article.updatedAt, 'en-IN')}
                    </div>
                    <div className="flex items-center gap-1">
                      <Tag className="h-4 w-4" />
                      {article.category}
                    </div>
                    <div className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-medium">
                      {readTime(article.content)} min read
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {(article.tags ?? []).map((tag) => (
                      <span key={tag} className="bg-gray-100 text-gray-700 px-3 py-1 rounded-full text-xs font-medium">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 text-sm text-gray-600">
                    <div className="flex items-center gap-1">
                      <Eye className="h-4 w-4" />
                      {article.viewCount} views
                    </div>
                    <div className="flex items-center gap-1">
                      <ThumbsUp className="h-4 w-4" />
                      {article.helpful} helpful
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-6" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => handlePublish(article)}
                    disabled={busyId === article.id}
                    className="p-2 hover:bg-blue-100 rounded-lg transition-colors text-blue-600"
                    aria-label={article.status === 'published' ? 'Unpublish' : 'Publish'}
                    title={article.status === 'published' ? 'Move back to drafts' : 'Publish'}
                  >
                    {article.status === 'published' ? <Undo2 className="h-5 w-5" /> : <Send className="h-5 w-5" />}
                  </button>
                  <button
                    onClick={() => openEdit(article)}
                    className="p-2 hover:bg-amber-100 rounded-lg transition-colors text-amber-600"
                    aria-label="Edit"
                    title="Edit Article"
                  >
                    <Edit className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => handleDelete(article)}
                    disabled={busyId === article.id}
                    className="p-2 hover:bg-red-100 rounded-lg transition-colors text-red-600"
                    aria-label="Archive"
                    title="Archive Article"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          ))}

        {!isLoading && !loadError && filteredArticles.length === 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center shadow-sm">
            <FileText className="h-12 w-12 text-gray-300 mx-auto mb-2" />
            <p className="text-gray-600 font-medium">No articles found</p>
            <p className="text-gray-500 text-sm">
              {articles.length ? 'Try adjusting your search or filters' : 'Write the first article with New Article'}
            </p>
          </div>
        )}
      </div>

      <ModalWrapper isOpen={!!reading} onClose={() => setReading(null)} title={reading?.title} size="xl">
        {reading && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-sm text-gray-600">
              <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-medium">{reading.category}</span>
              {reading.productModel && <span>Model: {reading.productModel}</span>}
              {reading.author && <span>By {reading.author}</span>}
              <span>{reading.viewCount} views</span>
            </div>
            {reading.summary && <p className="text-gray-700 font-medium">{reading.summary}</p>}
            <div className="text-gray-800 whitespace-pre-line leading-relaxed">{reading.content}</div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
              <span className="text-sm text-gray-600">Was this helpful?</span>
              <button
                onClick={() => handleVote(reading, true)}
                disabled={busyId === reading.id}
                className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium text-green-600 ${
                  myVotes[reading.id] === true ? 'bg-green-100' : 'hover:bg-green-100'
                }`}
              >
                <ThumbsUp className="h-4 w-4" />
                Yes ({reading.helpful})
              </button>
              <button
                onClick={() => handleVote(reading, false)}
                disabled={busyId === reading.id}
                className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium text-red-600 ${
                  myVotes[reading.id] === false ? 'bg-red-100' : 'hover:bg-red-100'
                }`}
              >
                <ThumbsDown className="h-4 w-4" />
                No ({reading.unhelpful})
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit Article' : 'New Article'}
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Title *</label>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              maxLength={255}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Summary</label>
            <input
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              maxLength={2000}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Content *</label>
            <textarea
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              rows={10}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ArticleCategory })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
              >
                {ARTICLE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Product model</label>
              <input
                value={form.productModel}
                onChange={(e) => setForm({ ...form, productModel: e.target.value })}
                maxLength={100}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Tags (comma separated)</label>
              <input
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex gap-3 text-sm text-gray-700">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />
              Featured
            </label>
            {!editing && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} />
                Publish now (otherwise saved as draft)
              </label>
            )}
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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Save article'}
            </button>
          </div>
        </form>
      </ModalWrapper>
    </div>
  );
}

function StatButton({
  label,
  value,
  hint,
  icon,
  tone,
  onClick,
}: {
  label: string;
  value: number;
  hint: string;
  icon: React.ReactNode;
  tone: string;
  onClick?: () => void;
}) {
  const body = (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-gray-600">{label}</p>
        <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
        <p className="text-xs text-gray-500 mt-1">{hint}</p>
      </div>
      <div className={`${tone} p-3 rounded-lg`}>{icon}</div>
    </div>
  );
  if (!onClick) {
    return <div className="bg-white rounded-lg border-2 border-gray-200 p-5 shadow-sm">{body}</div>;
  }
  return (
    <button
      onClick={onClick}
      className="bg-white rounded-lg border-2 border-gray-200 p-5 shadow-sm hover:shadow-lg hover:border-blue-500 transition-all text-left"
    >
      {body}
    </button>
  );
}
