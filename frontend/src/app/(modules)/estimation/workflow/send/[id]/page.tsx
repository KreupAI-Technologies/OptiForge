'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { costEstimateService, type CostEstimate } from '@/services/estimation-cost-estimate.service'
import { ArrowLeft, Send, Mail, FileText, AlertCircle, Download } from 'lucide-react'

/** Drafts the cover email from the estimate; the user can edit it. */
function draftEmail(est: CostEstimate | null): { subject: string; message: string } {
  if (!est) return { subject: '', message: '' }
  const name = est.title || est.estimateNumber
  return {
    subject: `Estimate ${est.estimateNumber}${est.title ? ` - ${est.title}` : ''}`,
    message: [
      est.customerName ? `Dear ${est.customerName},` : 'Hello,',
      '',
      `Please find attached our estimate for ${name}.`,
      '',
      'If you have any questions or need clarifications, please contact us.',
      '',
      'Best regards,',
      'Estimation Team',
    ].join('\n'),
  }
}

export default function SendEstimatePage() {
  const router = useRouter()
  const params = useParams()
  const estimateId = params?.id as string

  const [estimate, setEstimate] = useState<CostEstimate | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [validityDays, setValidityDays] = useState('30')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  useEffect(() => {
    if (!estimateId) return
    let mounted = true
    costEstimateService
      .findOne('', estimateId)
      .then((est) => {
        if (!mounted) return
        setEstimate(est)
        const d = draftEmail(est)
        setSubject(d.subject)
        setMessage(d.message)
      })
      .catch(() => mounted && setLoadError('Estimate not found'))
    return () => {
      mounted = false
    }
  }, [estimateId])

  const handleSend = async () => {
    if (sending) return
    setSending(true)
    setSendError(null)
    try {
      const record = await costEstimateService.sendToCustomer('', estimateId, {
        channel: 'email',
        recipient: recipientEmail.trim(),
        subject,
        message,
        validityDays: Number(validityDays) || undefined,
      })
      if (record.status !== 'sent') {
        setSendError('The email could not be delivered. Check the mail server settings and try again.')
        return
      }
      router.push('/estimation/workflow/pending')
    } catch (err: any) {
      const m = err?.response?.data?.message
      setSendError(Array.isArray(m) ? m.join('; ') : m || 'Failed to send the estimate.')
    } finally {
      setSending(false)
    }
  }

  const handleDownload = async () => {
    const { blob, filename } = await costEstimateService.downloadExport('', estimateId, 'pdf')
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const canSend = !!estimate && /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(recipientEmail.trim()) && subject.trim().length > 0

  return (
    <div className="w-full h-full flex flex-col bg-gray-50">
      <div className="flex-none bg-white border-b border-gray-200 px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push('/estimation/workflow/drafts')}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="w-5 h-5" />
              Back
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Send Estimate</h1>
              <p className="text-sm text-gray-500 mt-1">{estimate?.estimateNumber ?? ''}</p>
            </div>
          </div>
          <button
            onClick={handleSend}
            disabled={sending || !canSend}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending...' : 'Send Estimate'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        {(sendError || loadError) && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4" />
            {sendError || loadError}
          </div>
        )}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2 space-y-3">
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                Estimate Summary
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-sm text-gray-500 mb-1">Title</p>
                  <p className="font-medium text-gray-900">{estimate?.title || '—'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Customer</p>
                  <p className="font-medium text-gray-900">{estimate?.customerName || '—'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Total Value</p>
                  <p className="font-semibold text-lg text-blue-600">
                    {estimate ? `${estimate.currency || '₹'} ${Number(estimate.totalCost || 0).toLocaleString()}` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Status</p>
                  <p className="font-medium text-gray-900">{estimate?.status ?? '—'}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
              <h2 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
                <Mail className="w-5 h-5 text-blue-600" />
                Email
              </h2>
              <p className="text-xs text-gray-500">The estimate PDF is attached to the email.</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Recipient Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Subject <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Message</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={8}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Validity (days)</label>
                <input
                  type="number"
                  min={1}
                  value={validityDays}
                  onChange={(e) => setValidityDays(e.target.value)}
                  className="w-40 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">Added to the email as the validity of the estimate.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">Attachment</h2>
              <button
                onClick={() => void handleDownload()}
                disabled={!estimate}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                Preview PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
