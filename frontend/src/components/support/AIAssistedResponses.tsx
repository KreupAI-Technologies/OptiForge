'use client'

import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { Sparkles, Copy, ThumbsUp, ThumbsDown, RefreshCw, MessageSquare, Send, BookOpen, Loader2 } from 'lucide-react'
import {
  supportAutomation,
  type ResponseTemplateRecord,
  type SuggestedReply,
} from '@/services/support-automation.service'
import { TicketPicker, errorText } from '@/components/support/automation/AutomationWidgets'

export type ResponseTone = 'professional' | 'friendly' | 'empathetic' | 'technical' | 'concise';

const TONES: ResponseTone[] = ['professional', 'friendly', 'empathetic', 'technical', 'concise']

/**
 * Suggested replies: drafts a reply to an open ticket from the best-matching
 * active response template and related published knowledge-base articles,
 * lets the agent edit and send it to the customer, and records whether the
 * template helped.
 */
export default function AIAssistedResponses() {
  const [ticketId, setTicketId] = useState('')
  const [selectedTone, setSelectedTone] = useState<ResponseTone>('professional')
  const [generating, setGenerating] = useState(false)
  const [suggestion, setSuggestion] = useState<SuggestedReply | null>(null)
  const [draft, setDraft] = useState('')
  const [templateId, setTemplateId] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [rated, setRated] = useState<boolean | null>(null)

  const [templates, setTemplates] = useState<ResponseTemplateRecord[] | null>(null)
  const [templatesError, setTemplatesError] = useState<string | null>(null)

  useEffect(() => {
    supportAutomation.templates.list()
      .then(rows => setTemplates(rows.filter(t => t.active).sort((a, b) => (b.usageCount ?? 0) - (a.usageCount ?? 0))))
      .catch(e => { setTemplatesError(errorText(e, 'Could not load templates')); setTemplates([]) })
  }, [])

  const generate = async () => {
    if (!ticketId) return
    setGenerating(true)
    setError(null)
    setNotice(null)
    setRated(null)
    try {
      const s = await supportAutomation.suggestReply(ticketId, selectedTone)
      setSuggestion(s)
      setDraft(s.response)
      setTemplateId(s.template?.id)
    } catch (e) {
      setError(errorText(e, 'Could not draft a reply'))
    } finally {
      setGenerating(false)
    }
  }

  const applyTemplate = (t: ResponseTemplateRecord) => {
    setDraft(t.body ?? '')
    setTemplateId(t.id)
    setRated(null)
    setNotice(`Loaded "${t.name}" into the draft.`)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft)
      setNotice('Copied to the clipboard.')
    } catch {
      setError('The browser did not allow copying.')
    }
  }

  const rate = async (helpful: boolean) => {
    if (!templateId) return
    setError(null)
    try {
      await supportAutomation.templateFeedback(templateId, helpful)
      setRated(helpful)
    } catch (e) {
      setError(errorText(e, 'Could not record feedback'))
    }
  }

  const send = async () => {
    if (!ticketId || !draft.trim()) return
    setSending(true)
    setError(null)
    try {
      await supportAutomation.sendReply(ticketId, draft, templateId)
      setNotice(`Reply sent on ${suggestion?.ticketNumber ?? 'the ticket'}.`)
    } catch (e) {
      setError(errorText(e, 'Could not send the reply'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="bg-white p-3">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
          Suggested Replies
        </h2>
        <p className="text-gray-600 mt-1">Drafts a reply from your best-matching response template and knowledge-base articles</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-3 bg-white border-b border-gray-200 space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">Draft a Reply</h3>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Ticket</label>
            <TicketPicker value={ticketId} onChange={id => { setTicketId(id); setSuggestion(null); setDraft(''); setTemplateId(undefined) }} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Tone</label>
            <div className="flex flex-wrap gap-2">
              {TONES.map(tone => (
                <button
                  key={tone}
                  onClick={() => setSelectedTone(tone)}
                  className={`px-4 py-2 rounded-lg capitalize transition-colors ${
                    selectedTone === tone ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>
          <Button
            onClick={generate}
            disabled={generating || !ticketId}
            className="w-full"
          >
            {generating ? <><RefreshCw className="h-4 w-4 animate-spin" /> Drafting…</> : <><Sparkles className="h-4 w-4" /> Draft Reply</>}
          </Button>
        </div>

        <div className="p-3 bg-white space-y-3">
          {error && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>}
          {notice && <div className="rounded border border-green-200 bg-green-50 p-2 text-sm text-green-700">{notice}</div>}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-gray-600" />
              <span className="font-medium text-gray-900">Draft</span>
              {suggestion && (
                <span className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded font-medium">
                  {suggestion.template ? `Template match ${suggestion.confidence}%` : 'No template matched'}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={copy} disabled={!draft}>
                <Copy /> Copy
              </Button>
              <button onClick={() => rate(true)} disabled={!templateId || rated !== null} title="The template helped" className={`px-3 py-1 rounded flex items-center gap-1 disabled:opacity-40 ${rated === true ? 'bg-green-100 text-green-700' : 'text-green-700 hover:bg-green-100'}`}>
                <ThumbsUp className="h-4 w-4" />
              </button>
              <button onClick={() => rate(false)} disabled={!templateId || rated !== null} title="The template did not help" className={`px-3 py-1 rounded flex items-center gap-1 disabled:opacity-40 ${rated === false ? 'bg-red-100 text-red-700' : 'text-red-700 hover:bg-red-100'}`}>
                <ThumbsDown className="h-4 w-4" />
              </button>
            </div>
          </div>
          <textarea
            value={draft}
            onChange={e => setDraft(e.target.value)}
            rows={10}
            placeholder="Choose a ticket and draft a reply, or use a template below."
            className="py-1.5 w-full bg-gray-50 text-gray-900 rounded border border-gray-300 px-2 text-sm"
          />
          {suggestion && (suggestion.articles ?? []).length > 0 && (
            <div className="text-sm text-gray-600 flex items-center gap-2 flex-wrap">
              <BookOpen className="h-4 w-4" /> Related articles:
              {(suggestion.articles ?? []).map(a => (
                <a key={a.id} href={`/support/knowledge/view/${a.id}`} className="text-blue-600 hover:underline">{a.title}</a>
              ))}
            </div>
          )}
          <div className="flex justify-end">
            <Button onClick={send} disabled={!ticketId || !draft.trim() || sending}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send to Customer
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-3 bg-white border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Response Templates</h3>
          <p className="text-sm text-gray-600 mt-1">Active templates, most used first</p>
        </div>
        <div className="divide-y divide-gray-200">
          {templates === null && <p className="p-3 text-sm text-gray-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
          {templatesError && <p className="p-3 text-sm text-red-600">{templatesError}</p>}
          {templates && !templatesError && templates.length === 0 && (
            <p className="p-3 text-sm text-gray-500">No active templates. Create them under Support → Automation → Responses.</p>
          )}
          {(templates ?? []).map(t => (
            <div key={t.id} className="p-3 hover:bg-gray-50 transition-colors">
              <div className="flex items-center gap-3 mb-2">
                <h4 className="font-semibold text-gray-900">{t.name}</h4>
                {t.category && <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">{t.category}</span>}
              </div>
              <p className="text-sm text-gray-700 mb-2 whitespace-pre-wrap line-clamp-3">{t.body}</p>
              <div className="flex items-center justify-between pt-3 border-t border-gray-200 text-sm">
                <div className="flex items-center gap-3">
                  <span className="text-gray-600">Used: <span className="font-medium text-gray-900">{t.usageCount} times</span></span>
                  <span className="text-gray-600">Helpful: <span className="font-medium text-gray-900">{Number(t.effectivenessRate) > 0 ? `${Number(t.effectivenessRate).toFixed(0)}%` : 'not rated'}</span></span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => applyTemplate(t)}>
                  <Copy /> Use Template
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
