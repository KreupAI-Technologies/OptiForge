'use client'

import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { costEstimateService } from '@/services/estimation-cost-estimate.service'
import { estimationCommentService } from '@/services/estimation-comment.service'
import { ArrowLeft, Send, User, Calendar } from 'lucide-react';
import { currentActorName } from '@/lib/current-actor';
import { currencySign } from '@/lib/currency';

const companyId = 'default-company-id'

interface Comment {
  id: string
  author: string
  role: string
  message: string
  timestamp: string
  type: 'comment' | 'approval' | 'rejection' | 'query'
}

export default function EstimateCommentsPage() {
  // The document decides the sign; a new one follows the company.
  const [docCurrency, setDocCurrency] = useState<string>();
  const router = useRouter()
  const params = useParams()
  const estimateId = params?.id as string

  const [newComment, setNewComment] = useState('')
  const [comments, setComments] = useState<Comment[]>([])
  const [posting, setPosting] = useState(false)

  const [estimateData, setEstimateData] = useState({
    estimateNumber: '',
    projectName: '',
    customerName: '',
    estimatedValue: 0,
    status: ''
  })

  const loadComments = useCallback(async () => {
    if (!estimateId) return
    try {
      const data = await estimationCommentService.getComments(estimateId)
      const list = Array.isArray(data) ? data : []
      const allowed = ['comment', 'approval', 'rejection', 'query']
      const mapped: Comment[] = list.map((c) => {
        const rawType = (c.commentType || 'comment').toLowerCase()
        const type = (allowed.includes(rawType) ? rawType : 'comment') as Comment['type']
        return {
          id: c.id,
          author: c.authorName || 'Unknown',
          role: '',
          message: c.message,
          timestamp: c.createdAt ? dateTimeText(c.createdAt) : '',
          type,
        }
      })
      setComments(mapped)
    } catch (err) {
      console.error('Failed to load comments:', err)
      setComments([])
    }
  }, [estimateId])

  useEffect(() => {
    if (!estimateId) return
    let mounted = true
    const loadEstimate = async () => {
      try {
        const est = await costEstimateService.findOne(companyId, estimateId)
        setDocCurrency((est as { currency?: string } | null)?.currency);
        if (!mounted || !est) return
        setEstimateData({
          estimateNumber: est.estimateNumber || '',
          projectName: est.title || '',
          customerName: est.customerName || '',
          estimatedValue: est.totalCost || 0,
          status: est.status || '',
        })
      } catch (err) {
        console.error('Failed to load estimate:', err)
      }
    }
    loadEstimate()
    loadComments()
    return () => {
      mounted = false
    }
  }, [estimateId, loadComments])

  const handleBack = () => {
    router.push(`/estimation/workflow/pending/view/${estimateId}`)
  }

  const handleAddComment = async () => {
    if (!newComment.trim()) {
      alert('Please enter a comment')
      return
    }
    if (posting) return
    setPosting(true)
    try {
      await estimationCommentService.createComment({
        estimateId,
        message: newComment,
        authorName: currentActorName(),
        commentType: 'comment',
      })
      setNewComment('')
      await loadComments()
    } catch (err) {
      console.error('Failed to add comment:', err)
      alert('Failed to post comment. Please try again.')
    } finally {
      setPosting(false)
    }
  }

  const getCommentTypeColor = (type: string) => {
    switch (type) {
      case 'approval':
        return 'bg-green-50 border-green-200'
      case 'rejection':
        return 'bg-red-50 border-red-200'
      case 'query':
        return 'bg-yellow-50 border-yellow-200'
      default:
        return 'bg-white border-gray-200'
    }
  }

  const getCommentTypeBadge = (type: string) => {
    switch (type) {
      case 'approval':
        return 'bg-green-100 text-green-700'
      case 'rejection':
        return 'bg-red-100 text-red-700'
      case 'query':
        return 'bg-yellow-100 text-yellow-700'
      default:
        return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-none bg-white border-b border-gray-200 px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={handleBack}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Comments & Discussion</h1>
              <p className="text-sm text-gray-500 mt-1">{estimateData.estimateNumber}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-medium text-gray-900">{estimateData.projectName}</p>
            <p className="text-sm text-gray-600">{estimateData.customerName}</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="w-full">
          <div className="grid grid-cols-3 gap-3">
            {/* Main Content - Comments Thread */}
            <div className="col-span-2 space-y-3">
              {/* Estimate Summary */}
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Estimate Details</p>
                    <p className="text-base font-semibold text-gray-600 mt-1">{estimateData.estimateNumber}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">Estimated Value</p>
                    <p className="text-xl font-semibold text-gray-900">{currencySign(docCurrency)}{(estimateData.estimatedValue ?? 0).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Comments List */}
              <div className="space-y-2">
                <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                  Discussion Thread ({comments.length})
                </h2>

                {comments.length === 0 && (
                  <div className="rounded-lg border border-gray-200 bg-white p-3 text-center text-sm text-gray-500">
                    No comments yet. Be the first to add one.
                  </div>
                )}

                {comments.map((comment) => (
                  <div
                    key={comment.id}
                    className={`rounded-lg border p-3 ${getCommentTypeColor(comment.type)}`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="flex-shrink-0 text-gray-400">
                          <User className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{comment.author}</p>
                          <p className="text-xs text-gray-600">{comment.role}</p>
                        </div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getCommentTypeBadge(comment.type)}`}>
                        {(comment.type ?? '').charAt(0).toUpperCase() + (comment.type ?? '').slice(1)}
                      </span>
                    </div>

                    <p className="text-sm text-gray-900 mb-2">{comment.message}</p>

                    <div className="flex items-center gap-2 text-xs text-gray-600">
                      <Calendar className="w-3 h-3" />
                      <span>{comment.timestamp}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Comment Form */}
              <div className="bg-white rounded-lg border border-gray-200 p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Add Comment</h3>

                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Your Comment
                    </label>
                    <textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      rows={4}
                      placeholder="Type your comment, question, or feedback here..."
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      onClick={handleAddComment}
                      disabled={posting}
                    >
                      <Send />
                      {posting ? 'Posting...' : 'Post Comment'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Sidebar - Activity Summary */}
            <div className="col-span-1">
              <div className="bg-white rounded-lg border border-gray-200 p-3 sticky top-6">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Activity Summary</h3>

                <div className="space-y-2">
                  <div>
                    <p className="text-sm text-gray-500 mb-1">Total Comments</p>
                    <p className="text-xl font-semibold text-gray-900">{comments.length}</p>
                  </div>

                  <div className="pt-3 border-t border-gray-200">
                    <p className="text-sm text-gray-500 mb-1">Status</p>
                    <span className="inline-flex px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs font-medium">
                      {estimateData.status}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-gray-200">
                    <p className="text-sm font-medium text-gray-900 mb-2">Comment Types</p>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">General Comments</span>
                        <span className="font-semibold text-gray-900">
                          {comments.filter(c => c.type === 'comment').length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Queries</span>
                        <span className="font-semibold text-yellow-600">
                          {comments.filter(c => c.type === 'query').length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Approvals</span>
                        <span className="font-semibold text-green-600">
                          {comments.filter(c => c.type === 'approval').length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Rejections</span>
                        <span className="font-semibold text-red-600">
                          {comments.filter(c => c.type === 'rejection').length}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-200">
                    <p className="text-sm font-medium text-gray-900 mb-2">Participants</p>
                    <div className="space-y-2">
                      {Array.from(new Set(comments.map(c => c.author))).map((author) => (
                        <div key={author} className="flex items-center gap-2">
                          <div className="flex-shrink-0 text-gray-400">
                            <User className="h-4 w-4" />
                          </div>
                          <span className="text-sm text-gray-900">{author}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
