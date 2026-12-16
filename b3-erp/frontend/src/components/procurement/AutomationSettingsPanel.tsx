'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Settings } from 'lucide-react'
import {
  procurementAutomationRuleService,
  type ProcurementAutomationSettings,
} from '@/services/procurement-automation-rule.service'

const DEFAULTS: ProcurementAutomationSettings = {
  confidenceThreshold: 85,
  learningMode: 'continuous',
  anomalyDetection: true,
  autoApproveUnderThreshold: true,
  autoApproveThreshold: 0,
  supplierMatching: true,
  predictiveOrdering: false,
  contractRenewals: true,
}

const TOGGLES: Array<[keyof ProcurementAutomationSettings, string]> = [
  ['autoApproveUnderThreshold', 'Auto-approve orders under threshold'],
  ['supplierMatching', 'Automatic supplier matching'],
  ['predictiveOrdering', 'Predictive demand ordering'],
  ['contractRenewals', 'Smart contract renewals'],
]

/** Configuration tab: the company's automation settings, saved to the backend. */
export function AutomationSettingsPanel() {
  const [form, setForm] = useState<ProcurementAutomationSettings>(DEFAULTS)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    procurementAutomationRuleService
      .getSettings()
      .then((s) => setForm({ ...DEFAULTS, ...s, autoApproveThreshold: Number(s.autoApproveThreshold) || 0 }))
      .catch((err) => setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed to load settings' }))
  }, [])

  const run = async (fn: () => Promise<ProcurementAutomationSettings>, done: string) => {
    setBusy(true)
    setMessage(null)
    try {
      const s = await fn()
      setForm({ ...DEFAULTS, ...s, autoApproveThreshold: Number(s.autoApproveThreshold) || 0 })
      setMessage({ ok: true, text: done })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Request failed' })
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(
      () =>
        procurementAutomationRuleService.updateSettings({
          confidenceThreshold: form.confidenceThreshold,
          learningMode: form.learningMode,
          anomalyDetection: form.anomalyDetection,
          autoApproveUnderThreshold: form.autoApproveUnderThreshold,
          autoApproveThreshold: form.autoApproveThreshold,
          supplierMatching: form.supplierMatching,
          predictiveOrdering: form.predictiveOrdering,
          contractRenewals: form.contractRenewals,
        }),
      'Configuration saved.',
    )

  const reset = () => {
    if (!window.confirm('Reset the automation configuration to its defaults?')) return
    void run(() => procurementAutomationRuleService.resetSettings(), 'Configuration reset to defaults.')
  }

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-gray-900 mb-2">AI & Automation Configuration</h3>
      {message && (
        <div className={`rounded-lg px-3 py-2 text-sm ${message.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </div>
      )}
      <div className="space-y-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <h4 className="font-semibold text-gray-900 mb-2">AI Model Settings</h4>
          <div className="space-y-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Prediction Confidence Threshold</label>
              <input
                type="range"
                min="50"
                max="100"
                value={form.confidenceThreshold}
                onChange={(e) => setForm({ ...form, confidenceThreshold: Number(e.target.value) })}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>50%</span>
                <span>Current: {form.confidenceThreshold}%</span>
                <span>100%</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Learning Mode</label>
              <select
                value={form.learningMode}
                onChange={(e) => setForm({ ...form, learningMode: e.target.value as ProcurementAutomationSettings['learningMode'] })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="continuous">Continuous Learning</option>
                <option value="scheduled">Scheduled Training</option>
                <option value="manual">Manual Updates</option>
              </select>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="rounded border-gray-300"
                checked={form.anomalyDetection}
                onChange={(e) => setForm({ ...form, anomalyDetection: e.target.checked })}
              />
              <span className="text-sm text-gray-700">Enable real-time anomaly detection</span>
            </label>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <h4 className="font-semibold text-gray-900 mb-2">Automation Rules</h4>
          <div className="space-y-3">
            {TOGGLES.map(([key, text]) => (
              <label key={key} className="flex items-center justify-between">
                <span className="text-sm text-gray-700">{text}</span>
                <input
                  type="checkbox"
                  className="rounded border-gray-300"
                  checked={Boolean(form[key])}
                  onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                />
              </label>
            ))}
            {form.autoApproveUnderThreshold && (
              <label className="flex items-center justify-between">
                <span className="text-sm text-gray-700">Auto-approve threshold (order value)</span>
                <input
                  type="number"
                  min={0}
                  value={form.autoApproveThreshold}
                  onChange={(e) => setForm({ ...form, autoApproveThreshold: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-40 px-3 py-1 border border-gray-300 rounded-lg"
                />
              </label>
            )}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <h4 className="font-semibold text-gray-900 mb-2">Integration Settings</h4>
          <p className="text-sm text-gray-600 mb-2">
            No external ERP or AI platform is connected. Integrations are managed by IT administration.
          </p>
          <Link
            href="/it-admin/settings"
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
          >
            <Settings className="w-4 h-4 text-gray-600" />
            <span className="text-gray-700">Open system settings</span>
          </Link>
        </div>

        <div className="flex items-center justify-end gap-3">
          {form.updatedAt && (
            <span className="text-xs text-gray-500 mr-auto">
              Last saved {new Date(form.updatedAt).toLocaleString()}
              {form.updatedBy ? ` by ${form.updatedBy}` : ''}
            </span>
          )}
          <button
            onClick={reset}
            disabled={busy}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
          >
            Reset to Defaults
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save Configuration'}
          </button>
        </div>
      </div>
    </div>
  )
}
