'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { SupportTroubleshootingService, type SupportTroubleshootingArticleRecord } from '@/services/support.service'
import {
  Search, Plus, AlertTriangle, CheckCircle, XCircle, Clock, AlertCircle,
  ChevronDown, ChevronUp, Tag, Eye, ThumbsUp, Wrench, X, Loader2, Edit, Trash2,
  Zap, Database, Network, Shield, Settings, BookOpen
} from 'lucide-react'

interface TroubleshootingArticle {
  id: string
  articleId: string
  title: string
  problem: string
  solution: string
  category: string
  severity: string
  steps: string[]
  causes: string[]
  prevention: string[]
  tags: string[]
  views: number
  helpful: number
  notHelpful: number
  lastUpdated: string
  author: string
  relatedArticles: string[]
  updatedAt: string
}

interface ArticleForm {
  id: string | null
  title: string
  problem: string
  solution: string
  category: string
  severity: string
  steps: string
  causes: string
  prevention: string
  tags: string
  author: string
  relatedArticles: string
}

const CATEGORY_OPTIONS = ['Login Issues', 'Performance', 'Errors', 'Configuration', 'Reports', 'Network']
const SEVERITIES = ['low', 'medium', 'high', 'critical']

const EMPTY_FORM: ArticleForm = {
  id: null, title: '', problem: '', solution: '', category: 'Errors', severity: 'medium',
  steps: '', causes: '', prevention: '', tags: '', author: '', relatedArticles: '',
}

const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : [])
const lines = (s: string) => s.split('\n').map(l => l.trim()).filter(Boolean)

const mapArticle = (r: SupportTroubleshootingArticleRecord): TroubleshootingArticle => ({
  id: r.id,
  articleId: r.articleId ?? '',
  title: r.title ?? '',
  problem: r.problem ?? '',
  solution: r.solution ?? '',
  category: r.category ?? '',
  severity: r.severity ?? 'medium',
  steps: list(r.steps),
  causes: list(r.causes),
  prevention: list(r.prevention),
  tags: list(r.tags),
  views: r.views ?? 0,
  helpful: r.helpful ?? 0,
  notHelpful: r.notHelpful ?? 0,
  lastUpdated: r.lastUpdated ?? (r.updatedAt ? r.updatedAt.slice(0, 10) : ''),
  author: r.author ?? '',
  relatedArticles: list(r.relatedArticles),
  updatedAt: r.updatedAt ?? '',
})

export default function Troubleshooting() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [expandedArticle, setExpandedArticle] = useState<string | null>(null)

  const [articles, setArticles] = useState<TroubleshootingArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [voted, setVoted] = useState<Record<string, boolean>>({})
  const [viewed, setViewed] = useState<Record<string, boolean>>({})
  const [form, setForm] = useState<ArticleForm | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await SupportTroubleshootingService.getArticles()
      setArticles((Array.isArray(rows) ? rows : []).map(mapArticle))
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load articles')
      setArticles([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const replace = (updated: TroubleshootingArticle) =>
    setArticles(prev => prev.map(a => (a.id === updated.id ? updated : a)))

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const withVotes = articles.filter(a => a.helpful + a.notHelpful > 0)
  const stats = {
    totalArticles: articles.length,
    critical: articles.filter(a => a.severity === 'critical').length,
    avgSteps: articles.length ? Math.round(articles.reduce((s, a) => s + (a.steps ?? []).length, 0) / (articles.length || 1)) : 0,
    avgHelpful: withVotes.length
      ? Math.round(withVotes.reduce((s, a) => s + (a.helpful / (a.helpful + a.notHelpful)) * 100, 0) / (withVotes.length || 1))
      : 0,
    categories: new Set(articles.map(a => a.category).filter(Boolean)).size,
    updatedThisWeek: articles.filter(a => a.updatedAt && new Date(a.updatedAt).getTime() > weekAgo).length,
  }

  const categories = ['all', ...Array.from(new Set([...CATEGORY_OPTIONS, ...articles.map(a => a.category).filter(Boolean)]))]
  const severities = ['all', ...SEVERITIES]

  const q = searchQuery.toLowerCase()
  const filteredArticles = articles.filter(article => {
    const matchesSearch = (article.title ?? '').toLowerCase().includes(q) ||
      (article.problem ?? '').toLowerCase().includes(q) ||
      (article.tags ?? []).some(tag => tag.toLowerCase().includes(q))
    const matchesCategory = categoryFilter === 'all' || article.category === categoryFilter
    const matchesSeverity = severityFilter === 'all' || article.severity === severityFilter
    return matchesSearch && matchesCategory && matchesSeverity
  })

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-100 text-red-800 border-red-200'
      case 'high': return 'bg-orange-100 text-orange-800 border-orange-200'
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'low': return 'bg-blue-100 text-blue-800 border-blue-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Login Issues': return <Shield className="h-4 w-4" />
      case 'Performance': return <Zap className="h-4 w-4" />
      case 'Errors': return <XCircle className="h-4 w-4" />
      case 'Configuration': return <Settings className="h-4 w-4" />
      case 'Reports': return <Database className="h-4 w-4" />
      case 'Network': return <Network className="h-4 w-4" />
      default: return <Wrench className="h-4 w-4" />
    }
  }

  const toggleExpand = async (id: string) => {
    const opening = expandedArticle !== id
    setExpandedArticle(opening ? id : null)
    if (opening && !viewed[id]) {
      setViewed(v => ({ ...v, [id]: true }))
      try {
        replace(mapArticle(await SupportTroubleshootingService.recordView(id)))
      } catch {
        /* a missed view count does not block reading */
      }
    }
  }

  /** Related articles are stored by their article code (TS-001). */
  const openRelated = (code: string) => {
    const target = articles.find(a => a.articleId === code || a.id === code)
    if (!target) {
      setActionError(`Related article ${code} was not found.`)
      return
    }
    setSearchQuery('')
    setCategoryFilter('all')
    setSeverityFilter('all')
    toggleExpand(target.id)
    setTimeout(() => document.getElementById(`ts-${target.id}`)?.scrollIntoView({ behavior: 'smooth' }), 50)
  }

  const sendFeedback = async (article: TroubleshootingArticle, helpful: boolean) => {
    if (busyId || voted[article.id]) return
    setBusyId(article.id)
    setActionError(null)
    try {
      replace(mapArticle(await SupportTroubleshootingService.recordFeedback(article.id, helpful)))
      setVoted(v => ({ ...v, [article.id]: true }))
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not record your feedback')
    } finally {
      setBusyId(null)
    }
  }

  const openEdit = (a: TroubleshootingArticle) => {
    setActionError(null)
    setForm({
      id: a.id, title: a.title, problem: a.problem, solution: a.solution, category: a.category || 'Errors',
      severity: a.severity, steps: (a.steps ?? []).join('\n'), causes: (a.causes ?? []).join('\n'),
      prevention: (a.prevention ?? []).join('\n'), tags: (a.tags ?? []).join(', '), author: a.author,
      relatedArticles: (a.relatedArticles ?? []).join(', '),
    })
  }

  const save = async () => {
    if (!form || saving) return
    if (!form.title.trim()) {
      setActionError('Title is required.')
      return
    }
    setSaving(true)
    setActionError(null)
    const payload: Partial<SupportTroubleshootingArticleRecord> = {
      title: (form.title ?? '').trim(),
      problem: form.problem,
      solution: form.solution,
      category: form.category,
      severity: form.severity,
      steps: lines(form.steps),
      causes: lines(form.causes),
      prevention: lines(form.prevention),
      tags: (form.tags ?? '').split(',').map(t => t.trim()).filter(Boolean),
      relatedArticles: (form.relatedArticles ?? '').split(',').map(t => t.trim()).filter(Boolean),
      author: form.author,
      lastUpdated: new Date().toISOString().slice(0, 10),
    }
    try {
      if (form.id) {
        await SupportTroubleshootingService.updateArticle(form.id, payload)
      } else {
        const next = articles.reduce((m, a) => Math.max(m, parseInt((a.articleId ?? '').replace(/\D/g, ''), 10) || 0), 0) + 1
        await SupportTroubleshootingService.createArticle({ ...payload, articleId: `TS-${String(next).padStart(3, '0')}` })
      }
      setForm(null)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not save the article')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (a: TroubleshootingArticle) => {
    if (busyId || !window.confirm(`Delete "${a.title}"?`)) return
    setBusyId(a.id)
    setActionError(null)
    try {
      await SupportTroubleshootingService.deleteArticle(a.id)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not delete the article')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="p-6 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Troubleshooting Guides</h1>
          <p className="text-gray-600 mt-1">Step-by-step solutions to common problems</p>
        </div>
        <button
          onClick={() => { setActionError(null); setForm(EMPTY_FORM) }}
          className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg hover:from-purple-700 hover:to-indigo-700"
        >
          <Plus className="h-4 w-4 inline mr-2" />
          Add Article
        </button>
      </div>

      {(loadError || actionError) && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError || actionError}
          {loadError && <button onClick={load} className="ml-auto underline">Retry</button>}
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2">
        {[
          { label: 'Total Articles', value: stats.totalArticles, icon: Wrench, tone: 'from-purple-500 to-purple-600', sub: 'text-purple-100', ic: 'text-purple-200' },
          { label: 'Critical', value: stats.critical, icon: AlertTriangle, tone: 'from-red-500 to-red-600', sub: 'text-red-100', ic: 'text-red-200' },
          { label: 'Avg Steps', value: stats.avgSteps, icon: Clock, tone: 'from-blue-500 to-blue-600', sub: 'text-blue-100', ic: 'text-blue-200' },
          { label: 'Avg Helpful', value: `${stats.avgHelpful}%`, icon: ThumbsUp, tone: 'from-green-500 to-green-600', sub: 'text-green-100', ic: 'text-green-200' },
          { label: 'Categories', value: stats.categories, icon: Tag, tone: 'from-indigo-500 to-indigo-600', sub: 'text-indigo-100', ic: 'text-indigo-200' },
          { label: 'Updated (7d)', value: stats.updatedThisWeek, icon: CheckCircle, tone: 'from-orange-500 to-orange-600', sub: 'text-orange-100', ic: 'text-orange-200' },
        ].map(card => (
          <div key={card.label} className={`bg-gradient-to-br ${card.tone} rounded-lg p-3 text-white shadow-lg`}>
            <div className="flex items-center justify-between">
              <div>
                <p className={`${card.sub} text-sm`}>{card.label}</p>
                <p className="text-2xl font-bold mt-1">{card.value}</p>
              </div>
              <card.icon className={`h-8 w-8 ${card.ic}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search troubleshooting articles..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat === 'all' ? 'All Categories' : cat}</option>
            ))}
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            {severities.map(sev => (
              <option key={sev} value={sev}>{sev === 'all' ? 'All Severities' : sev.charAt(0).toUpperCase() + sev.slice(1)}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 p-12 text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading articles…
        </div>
      )}

      {/* Articles List */}
      <div className="space-y-2">
        {!loading && filteredArticles.map((article) => (
          <div id={`ts-${article.id}`} key={article.id} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-5 cursor-pointer hover:bg-gray-50 transition-colors" onClick={() => toggleExpand(article.id)}>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`p-1.5 rounded ${getSeverityColor(article.severity)}`}>{getCategoryIcon(article.category)}</div>
                    {article.articleId && (
                      <code className="text-xs font-mono text-purple-600 bg-purple-50 px-2 py-1 rounded">{article.articleId}</code>
                    )}
                    <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getSeverityColor(article.severity)}`}>
                      {(article.severity ?? '').toUpperCase()}
                    </span>
                    {article.category && (
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full border border-blue-200">{article.category}</span>
                    )}
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-orange-600" />
                    {article.title}
                  </h3>
                  {article.problem && <p className="text-sm text-gray-700 mb-2"><strong>Problem:</strong> {article.problem}</p>}
                  {article.solution && (
                    <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
                      <strong>Quick Solution:</strong> {article.solution}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-xs text-gray-500 mt-3">
                    <span className="flex items-center gap-1"><Eye className="h-3 w-3" />{article.views} views</span>
                    <span className="flex items-center gap-1"><ThumbsUp className="h-3 w-3" />{article.helpful} helpful</span>
                    {article.author && <span>By {article.author}</span>}
                    {article.lastUpdated && <span>Updated: {article.lastUpdated}</span>}
                  </div>
                </div>
                <div className="ml-4">
                  {expandedArticle === article.id ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
                </div>
              </div>
            </div>

            {expandedArticle === article.id && (
              <div className="border-t border-gray-200 bg-gray-50 p-3 space-y-3">
                {(article.steps ?? []).length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <CheckCircle className="h-5 w-5 text-green-600" />
                      <h4 className="font-semibold text-gray-900">Step-by-Step Solution</h4>
                    </div>
                    <ol className="space-y-2">
                      {(article.steps ?? []).map((step, idx) => (
                        <li key={idx} className="flex items-start gap-3 bg-white rounded-lg p-3 border border-green-200">
                          <span className="flex-shrink-0 w-6 h-6 bg-green-100 text-green-800 rounded-full flex items-center justify-center text-sm font-semibold">{idx + 1}</span>
                          <p className="text-sm text-gray-700 pt-0.5">{step}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {(article.causes ?? []).length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <AlertTriangle className="h-5 w-5 text-orange-600" />
                      <h4 className="font-semibold text-gray-900">Common Causes</h4>
                    </div>
                    <ul className="space-y-2">
                      {(article.causes ?? []).map((cause, idx) => (
                        <li key={idx} className="flex items-start gap-2 bg-white rounded-lg p-3 border border-orange-200">
                          <span className="text-orange-600 mt-0.5">•</span>
                          <p className="text-sm text-gray-700">{cause}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(article.prevention ?? []).length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Shield className="h-5 w-5 text-blue-600" />
                      <h4 className="font-semibold text-gray-900">Prevention Tips</h4>
                    </div>
                    <ul className="space-y-2">
                      {(article.prevention ?? []).map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2 bg-white rounded-lg p-3 border border-blue-200">
                          <CheckCircle className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                          <p className="text-sm text-gray-700">{tip}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Tags</h4>
                    <div className="flex flex-wrap gap-2">
                      {(article.tags ?? []).length === 0 && <span className="text-xs text-gray-500">None</span>}
                      {(article.tags ?? []).map((tag, idx) => (
                        <span key={idx} className="px-3 py-1 bg-purple-100 text-purple-800 text-xs rounded-full border border-purple-200">{tag}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">Related Articles</h4>
                    <div className="flex flex-wrap gap-2">
                      {(article.relatedArticles ?? []).length === 0 && <span className="text-xs text-gray-500">None</span>}
                      {(article.relatedArticles ?? []).map((relId, idx) => (
                        <button
                          key={idx}
                          onClick={() => openRelated(relId)}
                          className="px-3 py-1 bg-blue-50 text-blue-700 text-xs rounded border border-blue-200 hover:bg-blue-100 transition-colors font-mono"
                        >
                          {relId}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                  <span className="text-sm text-gray-600">
                    Was this article helpful? ({article.helpful} yes · {article.notHelpful} no)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => sendFeedback(article, true)}
                      disabled={busyId === article.id || voted[article.id]}
                      className="px-4 py-2 text-sm font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 transition-colors flex items-center gap-1 disabled:opacity-50"
                    >
                      <ThumbsUp className="h-4 w-4" />
                      Yes
                    </button>
                    <button
                      onClick={() => sendFeedback(article, false)}
                      disabled={busyId === article.id || voted[article.id]}
                      className="px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors flex items-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      No
                    </button>
                    <button
                      onClick={() => openEdit(article)}
                      className="px-3 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-white flex items-center gap-1"
                    >
                      <Edit className="h-4 w-4" /> Edit
                    </button>
                    <button
                      onClick={() => remove(article)}
                      disabled={busyId === article.id}
                      className="px-3 py-2 text-sm text-red-700 border border-red-200 rounded-lg hover:bg-red-50 flex items-center gap-1 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Info Box */}
      <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
        <div className="flex items-start gap-3">
          <BookOpen className="h-5 w-5 text-purple-600 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-purple-900 mb-2">Still Need Help?</h3>
            <p className="text-sm text-purple-800 mb-3">
              If you couldn&apos;t resolve your issue with these guides, try our FAQs, user guides, or contact support for personalized assistance.
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push('/support/knowledge/faqs')}
                className="px-4 py-2 text-sm font-medium text-purple-700 bg-purple-100 rounded-lg hover:bg-purple-200 transition-colors"
              >
                Browse FAQs
              </button>
              <button
                onClick={() => router.push('/support/tickets/create')}
                className="px-4 py-2 text-sm font-medium text-purple-700 bg-purple-100 rounded-lg hover:bg-purple-200 transition-colors"
              >
                Contact Support
              </button>
            </div>
          </div>
        </div>
      </div>

      {!loading && !loadError && filteredArticles.length === 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
          <Wrench className="h-12 w-12 text-gray-400 mx-auto mb-2" />
          <p className="text-gray-600">
            {articles.length === 0 ? 'No troubleshooting articles yet. Add the first one.' : 'No troubleshooting articles found matching your filters.'}
          </p>
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-4">
              <h3 className="text-lg font-semibold text-gray-900">{form.id ? 'Edit Article' : 'Add Troubleshooting Article'}</h3>
              <button onClick={() => setForm(null)} className="text-gray-500 hover:text-gray-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-4 space-y-3">
              <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Title *" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="px-3 py-2 border border-gray-300 rounded-lg">
                  {CATEGORY_OPTIONS.map(c => <option key={c}>{c}</option>)}
                </select>
                <select value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })} className="px-3 py-2 border border-gray-300 rounded-lg">
                  {SEVERITIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                </select>
              </div>
              <textarea value={form.problem} onChange={e => setForm({ ...form, problem: e.target.value })} placeholder="Problem" rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <textarea value={form.solution} onChange={e => setForm({ ...form, solution: e.target.value })} placeholder="Quick solution" rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <textarea value={form.steps} onChange={e => setForm({ ...form, steps: e.target.value })} placeholder="Steps, one per line" rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <textarea value={form.causes} onChange={e => setForm({ ...form, causes: e.target.value })} placeholder="Common causes, one per line" rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <textarea value={form.prevention} onChange={e => setForm({ ...form, prevention: e.target.value })} placeholder="Prevention tips, one per line" rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <div className="grid grid-cols-3 gap-2">
                <input value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })} placeholder="Tags, comma separated" className="px-3 py-2 border border-gray-300 rounded-lg" />
                <input value={form.relatedArticles} onChange={e => setForm({ ...form, relatedArticles: e.target.value })} placeholder="Related (TS-001, …)" className="px-3 py-2 border border-gray-300 rounded-lg" />
                <input value={form.author} onChange={e => setForm({ ...form, author: e.target.value })} placeholder="Author" className="px-3 py-2 border border-gray-300 rounded-lg" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 p-4">
              <button onClick={() => setForm(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg">Cancel</button>
              <button onClick={save} disabled={saving} className="px-4 py-2 text-sm text-white bg-purple-600 rounded-lg hover:bg-purple-700 disabled:opacity-50">
                {saving ? 'Saving…' : form.id ? 'Save Changes' : 'Add Article'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
