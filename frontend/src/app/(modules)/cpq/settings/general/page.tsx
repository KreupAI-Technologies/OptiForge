'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Save, Settings } from 'lucide-react'
import { cpqSettingsService, type CPQSettings } from '@/services/cpq/cpq-settings.service'
import { apiError } from '@/services/cpq/http'

type Form = {
  defaultCurrency: string
  defaultQuoteValidityDays: string
  maxDiscountPercentage: string
  requireQuoteApproval: boolean
  autoApprovalThreshold: string
  requireDiscountApproval: boolean
  discountApprovalThreshold: string
  requireProposalApproval: boolean
  requireContractApproval: boolean
  defaultContractTermMonths: string
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(Number(v)))

function toForm(s: CPQSettings): Form {
  return {
    defaultCurrency: s.defaultCurrency ?? 'INR',
    defaultQuoteValidityDays: str(s.defaultQuoteValidityDays),
    maxDiscountPercentage: str(s.maxDiscountPercentage),
    requireQuoteApproval: !!s.requireQuoteApproval,
    autoApprovalThreshold: str(s.autoApprovalThreshold),
    requireDiscountApproval: !!s.requireDiscountApproval,
    discountApprovalThreshold: str(s.discountApprovalThreshold),
    requireProposalApproval: !!s.requireProposalApproval,
    requireContractApproval: !!s.requireContractApproval,
    defaultContractTermMonths: str(s.defaultContractTermMonths),
  }
}

const num = (v: string) => (v.trim() === '' ? null : Number(v))

const input = 'mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm'

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div>
        <h2 className="font-semibold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-600">{note}</p>
      </div>
      {children}
    </section>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-gray-800">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** The CPQ settings that quotes, proposals and contracts actually use. */
export default function CpqGeneralSettingsPage() {
  const [saved, setSaved] = useState<Form | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    cpqSettingsService
      .getSettings()
      .then((s) => {
        const f = toForm(s)
        setSaved(f)
        setForm(f)
      })
      .catch((e) => setError(apiError(e, 'Could not load CPQ settings').message))
  }, [])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setNotice(null)
    setForm((f) => (f ? { ...f, [k]: v } : f))
  }

  const save = async () => {
    if (!form) return
    setSaving(true)
    setError(null)
    try {
      const s = await cpqSettingsService.updateSettings({
        defaultCurrency: (form.defaultCurrency ?? '').trim().toUpperCase(),
        defaultQuoteValidityDays: Number(form.defaultQuoteValidityDays),
        maxDiscountPercentage: Number(form.maxDiscountPercentage),
        requireQuoteApproval: form.requireQuoteApproval,
        autoApprovalThreshold: num(form.autoApprovalThreshold),
        requireDiscountApproval: form.requireDiscountApproval,
        discountApprovalThreshold: num(form.discountApprovalThreshold),
        requireProposalApproval: form.requireProposalApproval,
        requireContractApproval: form.requireContractApproval,
        defaultContractTermMonths: Number(form.defaultContractTermMonths),
      })
      const f = toForm(s)
      setSaved(f)
      setForm(f)
      setNotice('Saved. New quotes and contracts use these settings.')
    } catch (e) {
      setError(apiError(e, 'Could not save CPQ settings').message)
    } finally {
      setSaving(false)
    }
  }

  const changed = !!form && !!saved && JSON.stringify(form) !== JSON.stringify(saved)

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3 max-w-4xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Settings className="w-6 h-6 text-gray-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">CPQ settings</h1>
            <p className="text-sm text-gray-600">
              Rules for this company&apos;s quotes, proposals and contracts. Document numbers are set under{' '}
              <Link href="/cpq/settings/numbering" className="text-blue-600 hover:underline">numbering</Link>.
            </p>
          </div>
        </div>
        <button
          onClick={() => void save()}
          disabled={!changed || saving}
          className="inline-flex items-center gap-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
        >
          <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-green-200 bg-green-50 text-sm text-green-800">{notice}</div>}

      {form && (
        <>
          <Section title="New quotes" note="Used when a quote is created without its own value.">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-sm text-gray-700">
                Currency (3-letter code)
                <input className={input + ' uppercase'} maxLength={3} value={form.defaultCurrency} onChange={(e) => set('defaultCurrency', e.target.value)} />
              </label>
              <label className="text-sm text-gray-700">
                Valid for (days)
                <input type="number" min={1} className={input} value={form.defaultQuoteValidityDays} onChange={(e) => set('defaultQuoteValidityDays', e.target.value)} />
              </label>
              <label className="text-sm text-gray-700">
                Maximum discount (%)
                <input type="number" min={0} max={100} step="0.01" className={input} value={form.maxDiscountPercentage} onChange={(e) => set('maxDiscountPercentage', e.target.value)} />
                <span className="text-xs text-gray-500">A quote or line with a larger discount can&apos;t be saved.</span>
              </label>
            </div>
          </Section>

          <Section title="Approval before a quote is sent" note="A quote that needs approval goes to the CPQ approvals inbox; someone other than its author approves it.">
            <Check label="Every quote needs approval" checked={form.requireQuoteApproval} onChange={(v) => set('requireQuoteApproval', v)} />
            {form.requireQuoteApproval && (
              <label className="block text-sm text-gray-700 max-w-xs">
                Except quotes up to this total (empty = none)
                <input type="number" min={0} className={input} value={form.autoApprovalThreshold} onChange={(e) => set('autoApprovalThreshold', e.target.value)} />
              </label>
            )}
            <Check label="Discounts above a limit need approval" checked={form.requireDiscountApproval} onChange={(v) => set('requireDiscountApproval', v)} />
            {form.requireDiscountApproval && (
              <label className="block text-sm text-gray-700 max-w-xs">
                Discount limit (%)
                <input type="number" min={0} max={100} step="0.01" className={input} value={form.discountApprovalThreshold} onChange={(e) => set('discountApprovalThreshold', e.target.value)} />
              </label>
            )}
          </Section>

          <Section title="Proposals and contracts" note="Approval steps and the term given to new contracts.">
            <Check label="Proposals need approval" checked={form.requireProposalApproval} onChange={(v) => set('requireProposalApproval', v)} />
            <Check label="Contracts need approval" checked={form.requireContractApproval} onChange={(v) => set('requireContractApproval', v)} />
            <label className="block text-sm text-gray-700 max-w-xs">
              Default contract term (months)
              <input type="number" min={1} className={input} value={form.defaultContractTermMonths} onChange={(e) => set('defaultContractTermMonths', e.target.value)} />
            </label>
          </Section>
        </>
      )}
    </div>
  )
}
