'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BookOpen, Search, Eye, ThumbsUp, Star, ExternalLink, Tag, FileText, Loader2, AlertCircle } from 'lucide-react'
import { KnowledgeBaseService, type KnowledgeArticle } from '@/services/support.service'

export type ArticleStatus = 'published' | 'draft' | 'archived';

export interface KBArticle {
  id: string;
  articleNumber: string;
  title: string;
  category: string;
  status: ArticleStatus;
  views: number;
  helpful: number;
  notHelpful: number;
  lastUpdated: string;
  author: string;
  tags: string[];
  attachedToTickets: number;
}

const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-1'

const toRow = (a: KnowledgeArticle & { relatedTickets?: string[] }): KBArticle => ({
  id: a.id,
  articleNumber: a.articleNumber,
  title: a.title,
  category: a.category || 'general',
  status: a.status,
  views: a.viewCount ?? 0,
  helpful: a.helpfulCount ?? 0,
  notHelpful: a.notHelpfulCount ?? 0,
  lastUpdated: a.updatedAt ? String(a.updatedAt).slice(0, 10) : '',
  author: a.authorName ?? '',
  tags: Array.isArray(a.tags) ? a.tags : [],
  attachedToTickets: Array.isArray(a.relatedTickets) ? (a.relatedTickets ?? []).length : 0,
})

/** Share of yes votes, on a 5-star scale; null with no votes. */
const rating = (a: KBArticle) =>
  a.helpful + a.notHelpful > 0 ? (a.helpful / (a.helpful + a.notHelpful)) * 5 : null

const CATEGORY_COLORS: Record<string, string> = {
  faq: 'bg-purple-100 text-purple-700',
  guide: 'bg-blue-100 text-blue-700',
  troubleshooting: 'bg-red-100 text-red-700',
  reference: 'bg-indigo-100 text-indigo-700',
  tutorial: 'bg-green-100 text-green-700',
  release: 'bg-yellow-100 text-yellow-700',
}

export default function KnowledgeBaseIntegration() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [articles, setArticles] = useState<KBArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const handle = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await KnowledgeBaseService.getArticles(COMPANY_ID, {
          status: 'published',
          search: searchQuery.trim() || undefined,
          limit: 100,
        })
        if (!cancelled) setArticles((res?.data ?? []).map(toRow))
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load articles')
          setArticles([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, searchQuery ? 300 : 0)
    return () => { cancelled = true; clearTimeout(handle) }
  }, [searchQuery])

  const totalViews = articles.reduce((sum, art) => sum + (Number(art.views) || 0), 0)
  const totalHelpful = articles.reduce((sum, art) => sum + (Number(art.helpful) || 0), 0)
  const rated = articles.map(rating).filter((r): r is number => r !== null)
  const avgRating = rated.length ? rated.reduce((a, b) => a + b, 0) / (rated.length || 1) : null
  const totalAttached = articles.reduce((sum, art) => sum + (Number(art.attachedToTickets) || 0), 0)

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
              <BookOpen className="h-8 w-8 text-blue-600" />
              Knowledge Base Integration
            </h2>
            <p className="text-gray-600 mt-1">Published self-service articles</p>
          </div>
          <button
            onClick={() => router.push('/support/knowledge/create')}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Create Article
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search knowledge base..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <Eye className="h-8 w-8 text-blue-600 mb-3" />
          <div className="text-3xl font-bold text-gray-900 mb-1">{totalViews.toLocaleString()}</div>
          <div className="text-sm text-gray-600">Total Views</div>
        </div>
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <ThumbsUp className="h-8 w-8 text-green-600 mb-3" />
          <div className="text-3xl font-bold text-green-600 mb-1">{totalHelpful.toLocaleString()}</div>
          <div className="text-sm text-gray-600">Helpful Votes</div>
        </div>
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <Star className="h-8 w-8 text-yellow-600 mb-3" />
          <div className="text-3xl font-bold text-yellow-600 mb-1">{avgRating === null ? '—' : `${avgRating.toFixed(1)} ★`}</div>
          <div className="text-sm text-gray-600">Avg Rating (from votes)</div>
        </div>
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <FileText className="h-8 w-8 text-purple-600 mb-3" />
          <div className="text-3xl font-bold text-purple-600 mb-1">{totalAttached}</div>
          <div className="text-sm text-gray-600">Linked Tickets</div>
        </div>
      </div>

      <div className="bg-white shadow-lg border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-6 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Knowledge Base Articles</h3>
          <p className="text-sm text-gray-600 mt-1">{articles.length} published articles</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin" /> Loading articles…
          </div>
        ) : articles.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            {searchQuery ? 'No published articles match your search.' : 'No published articles yet.'}
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {articles.map((article) => {
              const r = rating(article)
              return (
                <div key={article.id} className="p-6 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h4 className="text-lg font-semibold text-gray-900">{article.title}</h4>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${CATEGORY_COLORS[article.category] ?? 'bg-gray-100 text-gray-700'}`}>
                          {(article.category ?? '').replace(/[-_]/g, ' ').toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                        {article.author && <><span>By {article.author}</span><span>•</span></>}
                        {article.lastUpdated && <><span>Updated {article.lastUpdated}</span><span>•</span></>}
                        <span>{article.articleNumber}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 mb-3">
                        {(article.tags ?? []).map((tag, idx) => (
                          <span key={idx} className="flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
                            <Tag className="h-3 w-3" />
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={() => router.push(`/support/knowledge/view/${article.id}`)}
                      className="flex items-center gap-1 px-3 py-1 text-blue-600 hover:bg-blue-50 rounded"
                    >
                      <ExternalLink className="h-4 w-4" />
                      View
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-3 border-t border-gray-200">
                    <div>
                      <div className="flex items-center gap-1 text-sm text-gray-600 mb-1"><Eye className="h-4 w-4" />Views</div>
                      <div className="text-lg font-bold text-gray-900">{(article.views ?? 0).toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-sm text-gray-600 mb-1"><ThumbsUp className="h-4 w-4" />Helpful</div>
                      <div className="text-lg font-bold text-green-600">{(article.helpful ?? 0).toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-sm text-gray-600 mb-1"><Star className="h-4 w-4" />Rating</div>
                      <div className="text-lg font-bold text-yellow-600">{r === null ? '—' : `${r.toFixed(1)} ★`}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-sm text-gray-600 mb-1"><FileText className="h-4 w-4" />Linked tickets</div>
                      <div className="text-lg font-bold text-purple-600">{article.attachedToTickets}</div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
