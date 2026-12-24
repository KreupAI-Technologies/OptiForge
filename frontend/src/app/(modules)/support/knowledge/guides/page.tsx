'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { SupportGuideService, type SupportGuideRecord } from '@/services/support.service'
import { supportDesk } from '@/services/support-desk.service'
import { useAuth } from '@/context/AuthContext'
import {
  Search, Plus, BookOpen, Clock, Eye, ThumbsUp, ThumbsDown,
  Star, Play, FileText, CheckCircle, ArrowRight, AlertCircle,
  Grid, List, BookMarked, Calendar, Tag, X, Loader2, Edit, Trash2
} from 'lucide-react'
import { ListSelect } from '@/components/ui/ListSelect'
import { listStart } from '@/lib/option-lists'
import { useListValues } from '@/lib/option-lists'

interface Guide {
  id: string
  guideId: string
  title: string
  description: string
  content: string
  category: string
  difficulty: string
  readTime: string
  views: number
  helpful: number
  notHelpful: number
  lastUpdated: string
  author: string
  tags: string[]
  sections: number
  featured: boolean
  format: string
  createdAt: string
}

interface GuideForm {
  id: string | null
  title: string
  description: string
  content: string
  category: string
  difficulty: string
  readTime: string
  author: string
  tags: string
  featured: boolean
  format: string
}

const EMPTY_FORM: GuideForm = {
  id: null,
  title: '',
  description: '',
  content: '',
  category: listStart('support_guides_category'),
  difficulty: listStart('support_guides_difficulty'),
  readTime: '',
  author: '',
  tags: '',
  featured: false,
  format: 'Article',
}

const FORMATS = ['Article', 'Video', 'Interactive']

const mapGuide = (r: SupportGuideRecord): Guide => ({
  id: r.id,
  guideId: r.guideId ?? '',
  title: r.title ?? '',
  description: r.description ?? '',
  content: r.content ?? '',
  category: r.category ?? '',
  difficulty: r.difficulty ?? 'Beginner',
  readTime: r.readTime ?? '',
  views: r.views ?? 0,
  helpful: r.helpful ?? 0,
  notHelpful: r.notHelpful ?? 0,
  lastUpdated: r.lastUpdated ?? (r.updatedAt ? r.updatedAt.slice(0, 10) : ''),
  author: r.author ?? '',
  tags: Array.isArray(r.tags) ? r.tags : [],
  sections: r.sections ?? 0,
  featured: !!r.featured,
  format: r.format ?? 'Article',
  createdAt: r.createdAt ?? '',
})

/** Sections are the markdown "## " headings of the guide body. */
const countSections = (content: string) => (content.match(/^##\s+/gm) ?? []).length

/** Reading time at ~200 words a minute. */
const estimateReadTime = (content: string) => {
  const words = content.trim() ? content.trim().split(/\s+/).length : 0
  return `${Math.max(1, Math.round(words / 200))} min`
}

export default function Guides() {
  const { user } = useAuth()
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [difficultyFilter, setDifficultyFilter] = useState('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  const [guides, setGuides] = useState<Guide[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const [form, setForm] = useState<GuideForm | null>(null)
  const [saving, setSaving] = useState(false)

  const [reading, setReading] = useState<Guide | null>(null)
  const [voted, setVoted] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)

  const [request, setRequest] = useState<{ topic: string; details: string } | null>(null)
  const [requestDone, setRequestDone] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await SupportGuideService.getGuides()
      setGuides((Array.isArray(rows) ? rows : []).map(mapGuide))
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load guides')
      setGuides([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const guideCategories = useListValues('support_guides_category')
  const guideLevels = useListValues('support_guides_difficulty')
  const categories = ['all', ...Array.from(new Set([...guideCategories, ...guides.map(g => g.category).filter(Boolean)]))]
  const difficulties = ['all', ...guideLevels]

  const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000
  const readMinutes = guides.map(g => parseInt(g.readTime, 10)).filter(n => !Number.isNaN(n))
  const voted_ = guides.filter(g => g.helpful + g.notHelpful > 0)
  const stats = {
    totalGuides: guides.length,
    featured: guides.filter(g => g.featured).length,
    avgReadTime: readMinutes.length ? `${Math.round(readMinutes.reduce((a, b) => a + b, 0) / (readMinutes.length || 1))} min` : '—',
    avgHelpful: voted_.length
      ? Math.round(voted_.reduce((s, g) => s + (g.helpful / (g.helpful + g.notHelpful)) * 100, 0) / (voted_.length || 1))
      : 0,
    categories: new Set(guides.map(g => g.category).filter(Boolean)).size,
    newThisMonth: guides.filter(g => g.createdAt && new Date(g.createdAt).getTime() > monthAgo).length,
  }

  const q = searchQuery.toLowerCase()
  const filteredGuides = guides.filter(guide => {
    const matchesSearch = (guide.title ?? '').toLowerCase().includes(q) ||
      (guide.description ?? '').toLowerCase().includes(q) ||
      (guide.tags ?? []).some(tag => tag.toLowerCase().includes(q))
    const matchesCategory = categoryFilter === 'all' || guide.category === categoryFilter
    const matchesDifficulty = difficultyFilter === 'all' || guide.difficulty === difficultyFilter
    return matchesSearch && matchesCategory && matchesDifficulty
  })

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'Beginner': return 'bg-green-100 text-green-800 border-green-200'
      case 'Intermediate': return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'Advanced': return 'bg-red-100 text-red-800 border-red-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getFormatIcon = (format: string) => {
    switch (format) {
      case 'Video': return <Play className="h-4 w-4" />
      case 'Interactive': return <CheckCircle className="h-4 w-4" />
      default: return <FileText className="h-4 w-4" />
    }
  }

  const openRead = async (guide: Guide) => {
    setReading(guide)
    setActionError(null)
    try {
      const updated = mapGuide(await SupportGuideService.recordView(guide.id))
      setGuides(prev => prev.map(g => (g.id === updated.id ? updated : g)))
      setReading(updated)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not record the view')
    }
  }

  const sendFeedback = async (guide: Guide, helpful: boolean) => {
    if (busy || voted[guide.id]) return
    setBusy(true)
    setActionError(null)
    try {
      const updated = mapGuide(await SupportGuideService.recordFeedback(guide.id, helpful))
      setGuides(prev => prev.map(g => (g.id === updated.id ? updated : g)))
      setReading(updated)
      setVoted(v => ({ ...v, [guide.id]: true }))
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not record your feedback')
    } finally {
      setBusy(false)
    }
  }

  const openEdit = (g: Guide) => {
    setReading(null)
    setForm({
      id: g.id,
      title: g.title,
      description: g.description,
      content: g.content,
      category: g.category || 'Getting Started',
      difficulty: g.difficulty,
      readTime: g.readTime,
      author: g.author,
      tags: (g.tags ?? []).join(', '),
      featured: g.featured,
      format: g.format,
    })
  }

  const saveGuide = async () => {
    if (!form || saving) return
    if (!form.title.trim()) {
      setActionError('Title is required.')
      return
    }
    setSaving(true)
    setActionError(null)
    const payload: Partial<SupportGuideRecord> = {
      title: (form.title ?? '').trim(),
      description: form.description,
      content: form.content,
      category: form.category,
      difficulty: form.difficulty,
      readTime: (form.readTime ?? '').trim() || estimateReadTime(form.content),
      author: form.author,
      tags: (form.tags ?? '').split(',').map(t => t.trim()).filter(Boolean),
      featured: form.featured,
      format: form.format,
      sections: countSections(form.content),
      lastUpdated: new Date().toISOString().slice(0, 10),
    }
    try {
      if (form.id) {
        await SupportGuideService.updateGuide(form.id, payload)
      } else {
        await SupportGuideService.createGuide({
          ...payload,
          guideId: `GUIDE-${String(guides.length + 1).padStart(3, '0')}`,
        })
      }
      setForm(null)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not save the guide')
    } finally {
      setSaving(false)
    }
  }

  const deleteGuide = async (g: Guide) => {
    if (busy || !window.confirm(`Delete guide "${g.title}"?`)) return
    setBusy(true)
    setActionError(null)
    try {
      await SupportGuideService.deleteGuide(g.id)
      setReading(null)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not delete the guide')
    } finally {
      setBusy(false)
    }
  }

  const submitRequest = async () => {
    if (!request || saving) return
    if (!request.topic.trim()) {
      setActionError('Describe the topic you need a guide for.')
      return
    }
    setSaving(true)
    setActionError(null)
    try {
      const ticket = await supportDesk.create({
        subject: `Guide request: ${(request.topic ?? '').trim()}`,
        description: (request.details ?? '').trim() || `Please write a user guide on "${(request.topic ?? '').trim()}".`,
        ticketType: 'request',
        priority: 'low',
        channel: 'portal',
        customerName: user?.fullName || user?.username || 'Internal request',
        tags: ['guide-request', 'knowledge-base'],
      })
      setRequest(null)
      setRequestDone(ticket.ticketNumber ?? ticket.id)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not submit the request')
    } finally {
      setSaving(false)
    }
  }

  const ReadButton = ({ guide, solid }: { guide: Guide; solid?: boolean }) => (
    <button
      onClick={() => openRead(guide)}
      className={solid
        ? 'flex items-center gap-1 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg whitespace-nowrap ml-4'
        : 'flex items-center gap-1 text-sm font-medium text-purple-600 hover:text-purple-700'}
    >
      Read Guide
      <ArrowRight className="h-4 w-4" />
    </button>
  )

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">User Guides</h1>
          <p className="text-gray-600 mt-1">Step-by-step instructions and best practices</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-white border border-gray-300 rounded-lg">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 ${viewMode === 'grid' ? 'bg-purple-100 text-purple-600' : 'text-gray-600'} rounded-l-lg transition-colors`}
            >
              <Grid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 ${viewMode === 'list' ? 'bg-purple-100 text-purple-600' : 'text-gray-600'} rounded-r-lg transition-colors`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <Button
            onClick={() => { setActionError(null); setForm(EMPTY_FORM) }}
          >
            <Plus />
            Create Guide
          </Button>
        </div>
      </div>

      {(loadError || actionError) && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError || actionError}
          {loadError && (
            <button onClick={load} className="ml-auto underline">Retry</button>
          )}
        </div>
      )}
      {requestDone && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          <CheckCircle className="h-4 w-4" />
          Guide request logged as ticket {requestDone}.
          <button onClick={() => setRequestDone(null)} className="ml-auto"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2">
        {[
          { label: 'Total Guides', value: stats.totalGuides, icon: BookOpen, tone: 'bg-primary-600', sub: 'text-purple-100', ic: 'text-purple-200' },
          { label: 'Featured', value: stats.featured, icon: Star, tone: 'bg-amber-600', sub: 'text-yellow-100', ic: 'text-yellow-200' },
          { label: 'Avg Read Time', value: stats.avgReadTime, icon: Clock, tone: 'bg-primary-600', sub: 'text-blue-100', ic: 'text-blue-200' },
          { label: 'Avg Helpful', value: `${stats.avgHelpful}%`, icon: ThumbsUp, tone: 'bg-green-600', sub: 'text-green-100', ic: 'text-green-200' },
          { label: 'Categories', value: stats.categories, icon: Tag, tone: 'bg-primary-600', sub: 'text-indigo-100', ic: 'text-indigo-200' },
          { label: 'New This Month', value: stats.newThisMonth, icon: Calendar, tone: 'bg-orange-600', sub: 'text-orange-100', ic: 'text-orange-200' },
        ].map(card => (
          <div key={card.label} className={` ${card.tone} rounded-lg p-3 text-white`}>
            <div className="flex items-center justify-between">
              <div>
                <p className={`${card.sub} text-sm`}>{card.label}</p>
                <p className="text-xl font-semibold mt-1">{card.value}</p>
              </div>
              <card.icon className={`h-8 w-8 ${card.ic}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search guides..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat === 'all' ? 'All Categories' : cat}</option>
            ))}
          </select>
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {difficulties.map(diff => (
              <option key={diff} value={diff}>{diff === 'all' ? 'All Levels' : diff}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 p-3 text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading guides…
        </div>
      )}

      {/* Featured Guides */}
      {!loading && categoryFilter === 'all' && difficultyFilter === 'all' && !searchQuery && guides.some(g => g.featured) && (
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <Star className="h-4 w-4 text-yellow-600" />
            <h2 className="text-base font-semibold text-gray-900">Featured Guides</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {guides.filter(g => g.featured).slice(0, 3).map(guide => (
              <div
                key={guide.id}
                onClick={() => openRead(guide)}
                className="bg-white rounded-lg p-3 border border-gray-200 cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className={`px-2 py-1 rounded text-xs font-medium border ${getDifficultyColor(guide.difficulty)}`}>
                    {guide.difficulty}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    <Clock className="h-3 w-3" />
                    {guide.readTime}
                  </span>
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{guide.title}</h3>
                <p className="text-sm text-gray-600 line-clamp-2">{guide.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Guides Grid/List */}
      {!loading && (
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2' : 'space-y-2'}>
          {filteredGuides.map((guide) => (
            <div
              key={guide.id}
              className="bg-white rounded-lg border border-gray-200 overflow-hidden"
            >
              {viewMode === 'grid' ? (
                <div className="p-3">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {guide.featured && <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />}
                      {guide.guideId && (
                        <code className="text-xs font-mono text-purple-600 bg-purple-50 px-2 py-1 rounded">{guide.guideId}</code>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-gray-500">{getFormatIcon(guide.format)}</div>
                  </div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 line-clamp-2">{guide.title}</h3>
                  <p className="text-sm text-gray-600 mb-2 line-clamp-3">{guide.description}</p>
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getDifficultyColor(guide.difficulty)}`}>
                      {guide.difficulty}
                    </span>
                    {guide.category && (
                      <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-xs rounded border border-blue-200">{guide.category}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{guide.readTime || '—'}</span>
                    <span className="flex items-center gap-1"><Eye className="h-3 w-3" />{guide.views}</span>
                    <span className="flex items-center gap-1"><FileText className="h-3 w-3" />{guide.sections} sections</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {guide.tags.slice(0, 3).map((tag, idx) => (
                      <span key={idx} className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">{tag}</span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                    <span className="text-xs text-gray-500">{guide.author ? `By ${guide.author}` : ''}</span>
                    <ReadButton guide={guide} />
                  </div>
                </div>
              ) : (
                <div className="p-3 flex items-start gap-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          {guide.featured && <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />}
                          {guide.guideId && (
                            <code className="text-xs font-mono text-purple-600 bg-purple-50 px-2 py-1 rounded">{guide.guideId}</code>
                          )}
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getDifficultyColor(guide.difficulty)}`}>
                            {guide.difficulty}
                          </span>
                          {guide.category && (
                            <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-xs rounded border border-blue-200">{guide.category}</span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-gray-900 mb-1">{guide.title}</h3>
                        <p className="text-sm text-gray-600 mb-2">{guide.description}</p>
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{guide.readTime || '—'}</span>
                          <span className="flex items-center gap-1"><Eye className="h-3 w-3" />{guide.views} views</span>
                          <span className="flex items-center gap-1"><FileText className="h-3 w-3" />{guide.sections} sections</span>
                          <span className="flex items-center gap-1"><ThumbsUp className="h-3 w-3" />{guide.helpful} helpful</span>
                          {guide.author && <span>By {guide.author}</span>}
                          {guide.lastUpdated && <span>Updated: {guide.lastUpdated}</span>}
                        </div>
                      </div>
                      <ReadButton guide={guide} solid />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Info Box */}
      <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
        <div className="flex items-start gap-3">
          <BookMarked className="h-4 w-4 text-purple-600 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-purple-900 mb-2">Need help with a specific topic?</h3>
            <p className="text-sm text-purple-800 mb-2">
              Can&apos;t find the guide you&apos;re looking for? Check our FAQs, troubleshooting articles, or request a new guide topic.
            </p>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                onClick={() => router.push('/support/knowledge/faqs')}
              >
                Browse FAQs
              </Button>
              <Button
                variant="outline"
                onClick={() => { setActionError(null); setRequest({ topic: '', details: '' }) }}
              >
                Request Guide
              </Button>
            </div>
          </div>
        </div>
      </div>

      {!loading && !loadError && filteredGuides.length === 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-3 text-center">
          <BookOpen className="h-5 w-5 text-gray-400 mx-auto mb-2" />
          <p className="text-gray-600">
            {guides.length === 0 ? 'No guides yet. Create the first one.' : 'No guides found matching your filters.'}
          </p>
        </div>
      )}

      {/* Reader */}
      {reading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-auto rounded-lg bg-white">
            <div className="flex items-start justify-between border-b border-gray-200 p-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{reading.title}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  {[reading.guideId, reading.category, reading.difficulty, reading.readTime, reading.author && `By ${reading.author}`]
                    .filter(Boolean).join(' · ')}
                  {' · '}{reading.views} views
                </p>
              </div>
              <button onClick={() => setReading(null)} className="text-gray-500 hover:text-gray-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-3 space-y-2">
              {reading.description && <p className="text-sm text-gray-700">{reading.description}</p>}
              {reading.content ? (
                <pre className="whitespace-pre-wrap font-sans text-sm text-gray-800 bg-gray-50 border border-gray-200 rounded-lg p-3">{reading.content}</pre>
              ) : (
                <p className="text-sm text-gray-500 italic">This guide has no body text yet. Edit it to add the steps.</p>
              )}
              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                <span className="text-sm text-gray-600">
                  Was this guide helpful? ({reading.helpful} yes · {reading.notHelpful} no)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => sendFeedback(reading, true)}
                    disabled={busy || voted[reading.id]}
                  >
                    <ThumbsUp /> Yes
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => sendFeedback(reading, false)}
                    disabled={busy || voted[reading.id]}
                    className="text-red-700"
                  >
                    <ThumbsDown /> No
                  </Button>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => deleteGuide(reading)}
                  disabled={busy}
                  className="text-red-700"
                >
                  <Trash2 /> Delete
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openEdit(reading)}
                >
                  <Edit /> Edit
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-auto rounded-lg bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900">{form.id ? 'Edit Guide' : 'Create Guide'}</h3>
              <button onClick={() => setForm(null)} className="text-gray-500 hover:text-gray-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-3 space-y-3">
              <input
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                placeholder="Title *"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
              <textarea
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Short description"
                rows={2}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <ListSelect list="support_guides_category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="h-8 rounded border border-gray-300 px-2 text-sm" />
                <ListSelect list="support_guides_difficulty" value={form.difficulty} onChange={e => setForm({ ...form, difficulty: e.target.value })} className="h-8 rounded border border-gray-300 px-2 text-sm" />
                <select value={form.format} onChange={e => setForm({ ...form, format: e.target.value })} className="h-8 rounded border border-gray-300 px-2 text-sm">
                  {FORMATS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <textarea
                value={form.content}
                onChange={e => setForm({ ...form, content: e.target.value })}
                placeholder={'Guide body. Start each section with "## Heading".'}
                rows={10}
                className="py-1.5 w-full font-mono rounded border border-gray-300 px-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={form.readTime}
                  onChange={e => setForm({ ...form, readTime: e.target.value })}
                  placeholder={`Read time (auto: ${estimateReadTime(form.content)})`}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                />
                <input
                  value={form.author}
                  onChange={e => setForm({ ...form, author: e.target.value })}
                  placeholder="Author"
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                />
                <input
                  value={form.tags}
                  onChange={e => setForm({ ...form, tags: e.target.value })}
                  placeholder="Tags, comma separated"
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={form.featured} onChange={e => setForm({ ...form, featured: e.target.checked })} />
                Featured guide
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 p-3">
              <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              <Button
                onClick={saveGuide}
                disabled={saving}
              >
                {saving ? 'Saving…' : form.id ? 'Save Changes' : 'Create Guide'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Request a guide */}
      {request && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-lg rounded-lg bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900">Request a Guide</h3>
              <button onClick={() => setRequest(null)} className="text-gray-500 hover:text-gray-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-3 space-y-3">
              <p className="text-sm text-gray-600">Your request is logged as a support ticket for the knowledge team.</p>
              <input
                value={request.topic}
                onChange={e => setRequest({ ...request, topic: e.target.value })}
                placeholder="Topic *"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
              <textarea
                value={request.details}
                onChange={e => setRequest({ ...request, details: e.target.value })}
                placeholder="What should the guide cover?"
                rows={4}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 p-3">
              <Button variant="outline" onClick={() => setRequest(null)}>Cancel</Button>
              <Button
                onClick={submitRequest}
                disabled={saving}
              >
                {saving ? 'Submitting…' : 'Submit Request'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
