'use client'

import { Button } from '@/components/ui/button';
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Save,
  Eye,
  Users,
  Globe,
  Lock,
  AlertCircle,
  Plus,
  X,
  Upload,
  Link,
  Image,
  Code,
  List,
  Bold,
  Italic,
  Underline,
  Heading2,
  Quote,
  BookOpen,
  Edit3,
} from 'lucide-react';
import { KnowledgeBaseService } from '@/services/support.service'
import { AttachmentsService } from '@/services/attachments.service'
import { EmployeeOptions } from '@/components/ui/EmployeeOptions';

const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-1'

export default function CreateKnowledgeArticle() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    title: '',
    category: '',
    subcategory: '',
    summary: '',
    content: '',
    tags: [] as string[],
    visibility: 'public',
    relatedArticles: [] as string[],
    attachments: [] as string[],
    author: '',
    reviewers: [] as string[],
    status: 'draft'
  })

  const [currentTag, setCurrentTag] = useState('')
  const [currentArticle, setCurrentArticle] = useState('')
  const [currentReviewer, setCurrentReviewer] = useState('')
  const [submittingStatus, setSubmittingStatus] = useState<null | 'draft' | 'review' | 'published'>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [dragOver, setDragOver] = useState(false)
  const contentRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const MAX_FILE_BYTES = 10 * 1024 * 1024

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const picked = Array.from(list)
    const tooBig = picked.filter(f => f.size > MAX_FILE_BYTES)
    if (tooBig.length) setSubmitError(`Over 10MB, not added: ${tooBig.map(f => f.name).join(', ')}`)
    setFiles(prev => [...prev, ...picked.filter(f => f.size <= MAX_FILE_BYTES && !prev.some(p => p.name === f.name && p.size === f.size))])
  }

  /** Wraps the selected text of the editor in Markdown, or inserts a placeholder. */
  const applyFormat = (kind: 'bold' | 'italic' | 'underline' | 'heading' | 'quote' | 'list' | 'link' | 'image' | 'code') => {
    const el = contentRef.current
    const text = formData.content
    const start = el ? el.selectionStart : text.length
    const end = el ? el.selectionEnd : text.length
    const selected = text.slice(start, end)
    const lineStart = text.lastIndexOf('\n', start - 1) + 1
    let next = text
    let cursor = end
    const wrap = (before: string, after: string, placeholder: string) => {
      const body = selected || placeholder
      next = text.slice(0, start) + before + body + after + text.slice(end)
      cursor = start + before.length + body.length + after.length
    }
    const prefixLines = (prefix: string) => {
      const block = text.slice(lineStart, end) || 'item'
      const prefixed = block.split('\n').map(l => prefix + l).join('\n')
      next = text.slice(0, lineStart) + prefixed + text.slice(Math.max(end, lineStart))
      cursor = lineStart + prefixed.length
    }
    switch (kind) {
      case 'bold': wrap('**', '**', 'bold text'); break
      case 'italic': wrap('_', '_', 'italic text'); break
      case 'underline': wrap('<u>', '</u>', 'underlined text'); break
      case 'code': selected.includes('\n') ? wrap('```\n', '\n```', '') : wrap('`', '`', 'code'); break
      case 'link': wrap('[', '](https://)', 'link text'); break
      case 'image': wrap('![', '](https://)', 'image description'); break
      case 'heading': prefixLines('## '); break
      case 'quote': prefixLines('> '); break
      case 'list': prefixLines('- '); break
    }
    setFormData(prev => ({ ...prev, content: next }))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(cursor, cursor)
    })
  }

  const categories = [
    { id: 'faq', name: 'FAQ', subcategories: ['General', 'Account', 'Billing', 'Technical', 'Security'] },
    { id: 'guide', name: 'How-To Guide', subcategories: ['Getting Started', 'Advanced Features', 'Integration', 'Best Practices', 'Administration'] },
    { id: 'troubleshooting', name: 'Troubleshooting', subcategories: ['Login Issues', 'Performance', 'Errors', 'Configuration', 'Network'] },
    { id: 'reference', name: 'Reference Documentation', subcategories: ['API', 'Configuration', 'Architecture', 'Specifications'] },
    { id: 'tutorial', name: 'Tutorial', subcategories: ['Beginner', 'Intermediate', 'Advanced', 'Video Tutorials'] },
    { id: 'release', name: 'Release Notes', subcategories: ['Features', 'Bug Fixes', 'Breaking Changes', 'Deprecations'] }
  ]

  const selectedCategory = categories.find(cat => cat.id === formData.category)

  const addTag = () => {
    if (currentTag.trim() && !formData.tags.includes(currentTag.trim())) {
      setFormData(prev => ({
        ...prev,
        tags: [...prev.tags, currentTag.trim()]
      }))
      setCurrentTag('')
    }
  }

  const removeTag = (tag: string) => {
    setFormData(prev => ({
      ...prev,
      tags: (prev.tags ?? []).filter(t => t !== tag)
    }))
  }

  const addRelatedArticle = () => {
    if (currentArticle.trim() && !formData.relatedArticles.includes(currentArticle.trim())) {
      setFormData(prev => ({
        ...prev,
        relatedArticles: [...prev.relatedArticles, currentArticle.trim()]
      }))
      setCurrentArticle('')
    }
  }

  const removeRelatedArticle = (article: string) => {
    setFormData(prev => ({
      ...prev,
      relatedArticles: (prev.relatedArticles ?? []).filter(a => a !== article)
    }))
  }

  const addReviewer = () => {
    if (currentReviewer.trim() && !formData.reviewers.includes(currentReviewer.trim())) {
      setFormData(prev => ({
        ...prev,
        reviewers: [...prev.reviewers, currentReviewer.trim()]
      }))
      setCurrentReviewer('')
    }
  }

  const removeReviewer = (reviewer: string) => {
    setFormData(prev => ({
      ...prev,
      reviewers: (prev.reviewers ?? []).filter(r => r !== reviewer)
    }))
  }

  const handleSubmit = async (status: 'draft' | 'review' | 'published') => {
    if (submittingStatus) return
    if (!formData.title.trim()) {
      setSubmitError('Article title is required.')
      return
    }
    setSubmittingStatus(status)
    setSubmitError(null)
    try {
      const created = await KnowledgeBaseService.createArticle({
        companyId: COMPANY_ID,
        title: formData.title,
        content: formData.content,
        summary: formData.summary,
        category: formData.category,
        subcategory: formData.subcategory,
        tags: formData.tags,
        isPublic: status === 'published' && formData.visibility === 'public',
        isInternal: formData.visibility === 'internal',
        relatedArticles: formData.relatedArticles,
        authorName: formData.author || undefined,
      } as any)
      if (created?.id && files.length) {
        const uploaded = []
        for (const f of files) uploaded.push(await AttachmentsService.upload(f, 'support_kb_article', created.id))
        await KnowledgeBaseService.updateArticle(created.id, {
          attachments: { files: uploaded.map(a => ({ id: a.id, fileName: a.fileName, size: a.size })) },
        } as any)
      }
      if (status === 'published' && created?.id) {
        await KnowledgeBaseService.publishArticle(created.id)
      }
      router.push('/support/knowledge')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create article. Please try again.')
      setSubmittingStatus(null)
    }
  }

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Create Knowledge Article</h1>
          <p className="text-gray-600 mt-1">Write and publish articles to help users</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setPreview(p => !p)}
          >
            {preview ? <Edit3 className="h-4 w-4 inline mr-2" /> : <Eye className="h-4 w-4 inline mr-2" />}
            {preview ? 'Edit' : 'Preview'}
          </Button>
          <Button
            variant="outline"
            onClick={() => handleSubmit('draft')}
            disabled={submittingStatus !== null}
          >
            <Save />
            {submittingStatus === 'draft' ? 'Saving…' : 'Save Draft'}
          </Button>
        </div>
      </div>

      {submitError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {submitError}
        </div>
      )}

      {/* Guidelines */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <div className="flex items-start gap-3">
          <BookOpen className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-blue-900 mb-2">Writing Effective Knowledge Articles</h3>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• Use clear, concise language and avoid jargon when possible</li>
              <li>• Include step-by-step instructions with screenshots or examples</li>
              <li>• Add relevant tags to improve searchability</li>
              <li>• Link to related articles for comprehensive coverage</li>
              <li>• Review and update articles regularly to keep information current</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* Main Content - Left Column */}
        <div className="lg:col-span-2 space-y-3">
          {/* Basic Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Article Details
            </h2>

            <div className="space-y-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Article Title *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Enter a clear, descriptive title"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value, subcategory: '' })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Category</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Subcategory *
                  </label>
                  <select
                    value={formData.subcategory}
                    onChange={(e) => setFormData({ ...formData, subcategory: e.target.value })}
                    disabled={!formData.category}
                    className="h-8 w-full disabled:bg-gray-100 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Subcategory</option>
                    {selectedCategory?.subcategories.map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Summary *
                </label>
                <textarea
                  value={formData.summary}
                  onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                  placeholder="Brief summary of the article (2-3 sentences)"
                  rows={2}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Content Editor */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Article Content *</h2>

            {/* Formatting Toolbar */}
            {!preview && (
              <div className="flex flex-wrap items-center gap-2 mb-2 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                {([
                  ['bold', Bold, 'Bold'],
                  ['italic', Italic, 'Italic'],
                  ['underline', Underline, 'Underline'],
                  ['heading', Heading2, 'Heading'],
                  ['quote', Quote, 'Quote'],
                  ['list', List, 'Bulleted list'],
                  ['link', Link, 'Link'],
                  ['image', Image, 'Image'],
                  ['code', Code, 'Code'],
                ] as const).map(([kind, Icon, label]) => (
                  <Button
                    variant="ghost"
                    size="icon"
                    key={kind}
                    type="button"
                    title={label}
                    onClick={() => applyFormat(kind)}
                  >
                    <Icon />
                  </Button>
                ))}
              </div>
            )}

            {preview ? (
              <div className="min-h-[20rem] w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50">
                {formData.title && <h1 className="text-xl font-semibold text-gray-900 mb-2">{formData.title}</h1>}
                {formData.summary && <p className="text-gray-600 italic mb-2">{formData.summary}</p>}
                {formData.content ? (
                  <pre className="whitespace-pre-wrap font-sans text-sm text-gray-800">{formData.content}</pre>
                ) : (
                  <p className="text-sm text-gray-500">Nothing to preview yet.</p>
                )}
              </div>
            ) : (
              <textarea
                ref={contentRef}
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                placeholder="Write your article content here. Use markdown formatting for headings, lists, code blocks, etc."
                rows={20}
                className="py-1.5 w-full font-mono rounded border border-gray-300 px-2 text-sm"
              />
            )}

            <p className="text-xs text-gray-500 mt-2">
              Supports Markdown formatting. Use ## for headings, - for lists, ` for inline code, ``` for code blocks
            </p>
          </div>

          {/* Attachments */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Attachments
            </h2>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files) }}
              className={`border-2 border-dashed rounded-lg p-3 text-center ${dragOver ? 'border-purple-400 bg-purple-50' : 'border-gray-300'}`}
            >
              <Upload className="h-5 w-5 text-gray-400 mx-auto mb-3" />
              <p className="text-sm text-gray-600 mb-2">
                Drag and drop files here, or click to browse
              </p>
              <p className="text-xs text-gray-500">
                Support for images, PDFs, and documents (Max 10MB each). Files upload when the article is saved.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.md"
                className="hidden"
                onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
              />
              <Button
                variant="outline"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3"
              >
                Choose Files
              </Button>
            </div>
            {files.length > 0 && (
              <ul className="mt-3 space-y-1">
                {files.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="flex items-center justify-between text-sm bg-gray-50 border border-gray-200 rounded px-3 py-2">
                    <span className="truncate">{f.name} <span className="text-gray-500">({(f.size / 1024).toFixed(0)} KB)</span></span>
                    <button onClick={() => setFiles(prev => prev.filter((_, i) => i !== idx))} className="text-gray-500 hover:text-red-600">
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Sidebar - Right Column */}
        <div className="space-y-2">
          {/* Publishing Options */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Publishing
            </h2>

            <div className="space-y-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Visibility
                </label>
                <div className="space-y-2">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      name="visibility"
                      value="public"
                      checked={formData.visibility === 'public'}
                      onChange={(e) => setFormData({ ...formData, visibility: e.target.value })}
                      className="mr-2"
                    />
                    <Globe className="h-4 w-4 mr-2 text-green-600" />
                    <span className="text-sm">Public - Anyone can view</span>
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      name="visibility"
                      value="internal"
                      checked={formData.visibility === 'internal'}
                      onChange={(e) => setFormData({ ...formData, visibility: e.target.value })}
                      className="mr-2"
                    />
                    <Users className="h-4 w-4 mr-2 text-blue-600" />
                    <span className="text-sm">Internal - Staff only</span>
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      name="visibility"
                      value="private"
                      checked={formData.visibility === 'private'}
                      onChange={(e) => setFormData({ ...formData, visibility: e.target.value })}
                      className="mr-2"
                    />
                    <Lock className="h-4 w-4 mr-2 text-orange-600" />
                    <span className="text-sm">Private - Restricted access</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Author
                </label>
                <select
                  value={formData.author}
                  onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="">Select Author</option>
                  <option value="current">Current User</option>
                  <EmployeeOptions value={formData.author} />
                </select>
              </div>

              <div className="pt-3 border-t border-gray-200 space-y-2">
                <Button
                  onClick={() => handleSubmit('review')}
                  disabled={submittingStatus !== null}
                  className="w-full"
                >
                  {submittingStatus === 'review' ? 'Submitting…' : 'Submit for Review'}
                </Button>
                <Button
                  onClick={() => handleSubmit('published')}
                  disabled={submittingStatus !== null}
                  className="w-full"
                >
                  {submittingStatus === 'published' ? 'Publishing…' : 'Publish Now'}
                </Button>
              </div>
            </div>
          </div>

          {/* Tags */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Tags
            </h2>

            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={currentTag}
                  onChange={(e) => setCurrentTag(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                  placeholder="Add tag"
                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                />
                <Button
                  onClick={addTag}
                >
                  <Plus />
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                {(formData.tags ?? []).map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-purple-100 text-purple-800 text-xs rounded border border-purple-200"
                  >
                    {tag}
                    <button onClick={() => removeTag(tag)} className="hover:text-purple-900">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>

              <p className="text-xs text-gray-500">
                Suggested: account, login, setup, integration, troubleshooting
              </p>
            </div>
          </div>

          {/* Related Articles */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Related Articles
            </h2>

            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={currentArticle}
                  onChange={(e) => setCurrentArticle(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addRelatedArticle())}
                  placeholder="Article ID or URL"
                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                />
                <Button
                  onClick={addRelatedArticle}
                >
                  <Plus />
                </Button>
              </div>

              <div className="space-y-2">
                {(formData.relatedArticles ?? []).map((article, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2 bg-blue-50 border border-blue-200 rounded text-sm"
                  >
                    <span className="font-mono text-blue-800">{article}</span>
                    <button onClick={() => removeRelatedArticle(article)} className="text-blue-600 hover:text-blue-800">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Reviewers */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Reviewers
            </h2>

            <div className="space-y-3">
              <div className="flex gap-2">
                <select
                  value={currentReviewer}
                  onChange={(e) => setCurrentReviewer(e.target.value)}
                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="">Select Reviewer</option>
                  <EmployeeOptions value={currentReviewer} />
                </select>
                <Button
                  onClick={addReviewer}
                >
                  <Plus />
                </Button>
              </div>

              <div className="space-y-2">
                {(formData.reviewers ?? []).map((reviewer, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2 bg-green-50 border border-green-200 rounded text-sm"
                  >
                    <span className="text-green-800">{reviewer}</span>
                    <button onClick={() => removeReviewer(reviewer)} className="text-green-600 hover:text-green-800">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
