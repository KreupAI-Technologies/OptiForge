'use client'

import { useEffect, useMemo, useState } from 'react'
import { Bell, Save, Send } from 'lucide-react'
import { PricingCrud, FieldDef, ColumnDef, opts } from '@/components/cpq/PricingCrud'
import { cpqNotificationSettingService, notificationRows } from '@/services/cpq/cpq-orphans.service'
import { cpqSettingsService, CPQNotificationToggles } from '@/services/cpq/cpq-settings.service'
import { apiError, errorText } from '@/services/cpq/http'
import { Notice, NoticeState } from '@/components/cpq/CpqUi'

const TRIGGERS = opts({
  'quote-created': 'Quote created',
  'approval-required': 'Approval required',
  'quote-approved': 'Quote approved',
  'quote-rejected': 'Quote rejected',
  'quote-expiring': 'Quote expiring',
  'proposal-viewed': 'Proposal viewed',
  'contract-expiring': 'Contract expiring',
})
const RECIPIENTS = opts({ customer: 'Customer', owner: 'Quote owner', approver: 'Approver', manager: 'Sales manager' })

const templateFields: FieldDef[] = [
  { key: 'name', label: 'Template name', type: 'text', required: true },
  { key: 'trigger', label: 'Sent on', type: 'select', options: TRIGGERS, required: true },
  { key: 'recipient', label: 'To', type: 'select', options: RECIPIENTS, required: true },
  { key: 'subject', label: 'Subject', type: 'text', required: true, help: 'Placeholders: {{quote_number}}, {{customer_name}}, {{quote_value}}, {{valid_until}}' },
  { key: 'body', label: 'Body', type: 'textarea', required: true },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]
const templateColumns: ColumnDef[] = [
  { label: 'Template', render: (r) => r.name ?? '' },
  { label: 'Sent on', render: (r) => TRIGGERS.find((t) => t.value === r.trigger)?.label ?? String(r.trigger ?? '') },
  { label: 'To', render: (r) => RECIPIENTS.find((t) => t.value === r.recipient)?.label ?? String(r.recipient ?? '') },
  { label: 'Subject', render: (r) => r.subject ?? '' },
]

const ruleFields: FieldDef[] = [
  { key: 'name', label: 'Rule name', type: 'text', required: true },
  {
    key: 'trigger',
    label: 'When',
    type: 'select',
    required: true,
    options: opts({ 'approval-pending': 'Approval pending', 'customer-no-response': 'Customer has not responded', 'quote-expiring': 'Quote expiring unactioned' }),
  },
  { key: 'threshold', label: 'After', type: 'number', required: true },
  { key: 'unit', label: 'Unit', type: 'select', options: opts({ hours: 'Hours', days: 'Days' }), required: true },
  { key: 'escalateTo', label: 'Escalate to', type: 'select', options: RECIPIENTS, required: true },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]
const ruleColumns: ColumnDef[] = [
  { label: 'Rule', render: (r) => r.name ?? '' },
  { label: 'When', render: (r) => String(r.trigger ?? '') },
  { label: 'After', render: (r) => `${r.threshold ?? ''} ${r.unit ?? ''}` },
  { label: 'Escalate to', render: (r) => RECIPIENTS.find((t) => t.value === r.escalateTo)?.label ?? String(r.escalateTo ?? '') },
]

const EVENTS: { key: keyof CPQNotificationToggles; label: string }[] = [
  { key: 'quoteCreated', label: 'Quote created' },
  { key: 'quoteApprovalRequired', label: 'Quote needs approval' },
  { key: 'quoteExpiring', label: 'Quote about to expire' },
  { key: 'proposalViewed', label: 'Customer viewed a proposal' },
  { key: 'contractExpiring', label: 'Contract about to expire' },
]

function EventPreferences() {
  const [toggles, setToggles] = useState<CPQNotificationToggles | null>(null)
  const [days, setDays] = useState(7)
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<NoticeState>(null)

  useEffect(() => {
    cpqSettingsService
      .getSettings()
      .then((s) => {
        const t: CPQNotificationToggles = {
          quoteCreated: false,
          quoteApprovalRequired: true,
          quoteExpiring: true,
          proposalViewed: false,
          contractExpiring: true,
          ...(s.notifications ?? {}),
        }
        setToggles(t)
        setDays(s.expirationReminderDays ?? 7)
        setSaved(JSON.stringify([t, s.expirationReminderDays ?? 7]))
      })
      .catch((err) => setNotice({ kind: 'error', text: errorText(apiError(err, 'Could not load the CPQ settings')) }))
  }, [])

  const dirty = toggles !== null && JSON.stringify([toggles, days]) !== saved

  return (
    <div className="mb-3 rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <Bell className="h-5 w-5 text-blue-600" /> Events
        </h3>
        <button
          type="button"
          disabled={!dirty || busy}
          onClick={async () => {
            if (!toggles) return
            setBusy(true)
            try {
              await cpqSettingsService.updateSettings({ notifications: toggles, expirationReminderDays: days })
              setSaved(JSON.stringify([toggles, days]))
              setNotice({ kind: 'ok', text: 'Notification events saved' })
            } catch (err) {
              setNotice({ kind: 'error', text: errorText(apiError(err, 'Could not save')) })
            } finally {
              setBusy(false)
            }
          }}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:bg-gray-400"
        >
          <Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save events'}
        </button>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {toggles && (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {EVENTS.map((e) => (
            <label key={e.key} className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={toggles[e.key]} onChange={(ev) => setToggles({ ...toggles, [e.key]: ev.target.checked })} />
              {e.label}
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm text-gray-700">
            Remind
            <input
              type="number"
              min={1}
              max={90}
              value={days}
              onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded border border-gray-300 px-2 py-1"
            />
            days before expiry
          </label>
        </div>
      )}
    </div>
  )
}

export default function CPQSettingsNotificationsPage() {
  const templates = useMemo(() => notificationRows('email-template', ['trigger', 'recipient', 'body']), [])
  const rules = useMemo(() => notificationRows('escalation-rule', ['trigger', 'threshold', 'unit', 'escalateTo']), [])
  return (
    <div className="w-full">
      <div className="px-3 pt-3">
        <h2 className="text-2xl font-bold text-gray-900">Notification Settings</h2>
        <p className="mb-3 text-sm text-gray-600">Events, email templates and escalation rules for CPQ</p>
        <EventPreferences />
      </div>
      <PricingCrud
        title="Email Templates"
        subtitle="Send a test to receive one filled with sample values"
        noun="email template"
        resource={templates as never}
        fields={templateFields}
        columns={templateColumns}
        defaults={{ trigger: 'quote-created', recipient: 'customer', isActive: true }}
        csvName="cpq-email-templates"
        search={(r) => `${r.name ?? ''} ${r.subject ?? ''}`}
        rowLabel={(r) => `Template ${r.name ?? ''}`}
        rowActions={(r) => [
          {
            label: 'Send test to me',
            icon: <Send className="inline h-4 w-4" />,
            done: 'Test sent to you',
            run: () => cpqNotificationSettingService.sendTest(r.id),
          },
        ]}
      />
      <PricingCrud
        title="Escalation Rules"
        subtitle="Who is told when CPQ work waits too long"
        noun="escalation rule"
        resource={rules as never}
        fields={ruleFields}
        columns={ruleColumns}
        defaults={{ trigger: 'approval-pending', threshold: 4, unit: 'hours', escalateTo: 'manager', isActive: true }}
        csvName="cpq-escalation-rules"
        search={(r) => `${r.name ?? ''} ${r.trigger ?? ''}`}
        rowLabel={(r) => `Rule ${r.name ?? ''}`}
      />
    </div>
  )
}
