'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Shell } from '@/components/sales/DialogShell'
import { vendorService, type Vendor } from '@/services/VendorService'
import { apiErrorMessage } from '@/services/purchase-requisition.service'

const PERIODS = ['Monthly', 'Quarterly', 'Half Yearly', 'Yearly', 'Ad-hoc'] as const
const WEIGHTS = { quality: 30, delivery: 25, price: 20, responsiveness: 15, compliance: 10 }
type Criterion = keyof typeof WEIGHTS

const isoDay = (d: Date) => d.toISOString().slice(0, 10)

/** Default period: the last full calendar quarter. */
function lastQuarter(today = new Date()) {
  const q = Math.floor(today.getMonth() / 3)
  const start = new Date(today.getFullYear(), (q - 1) * 3, 1)
  const end = new Date(today.getFullYear(), q * 3, 0)
  return { start: isoDay(start), end: isoDay(end) }
}

/**
 * Records a vendor evaluation (saved as a draft that another user approves).
 * Quality and delivery are prefilled from the vendor's goods receipts
 * (pass rate, on-time %), and can be overridden.
 */
export default function VendorEvaluationDialog({
  vendorId: initialVendorId,
  onClose,
  onSaved,
}: {
  vendorId?: string | null
  onClose: () => void
  onSaved: (evaluationNumber: string) => void
}) {
  const period = lastQuarter()
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [vendorId, setVendorId] = useState(initialVendorId ?? '')
  const [form, setForm] = useState({
    evaluationPeriod: 'Quarterly' as (typeof PERIODS)[number],
    evaluationPeriodStart: period.start,
    evaluationPeriodEnd: period.end,
    notes: '',
  })
  const [scores, setScores] = useState<Record<Criterion, string>>({
    quality: '',
    delivery: '',
    price: '',
    responsiveness: '',
    compliance: '',
  })
  const [measured, setMeasured] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    vendorService
      .getVendors({ limit: '500' })
      .then((res) => setVendors(Array.isArray(res?.data) ? res.data : Array.isArray(res) ? (res as Vendor[]) : []))
      .catch((e) => setError(apiErrorMessage(e, 'Could not load vendors.')))
  }, [])

  // Prefill quality / delivery from the vendor's receipts.
  useEffect(() => {
    setMeasured(null)
    if (!vendorId) return
    let cancelled = false
    vendorService
      .getVendorScorecard(vendorId)
      .then((m) => {
        if (cancelled || !m) return
        if (!m.totalDeliveries) {
          setMeasured('No goods receipts for this vendor yet: enter every score by hand.')
          return
        }
        setScores((s) => ({
          ...s,
          quality: String(Math.round(Number(m.qualityPassRate) || 0)),
          delivery: String(Math.round(Number(m.onTimeDeliveryPercentage) || 0)),
        }))
        setMeasured(
          `Quality and delivery prefilled from ${m.totalDeliveries} receipts on ${m.totalOrders} orders (pass rate, on-time %).`,
        )
      })
      .catch(() => {
        if (!cancelled) setMeasured(null)
      })
    return () => {
      cancelled = true
    }
  }, [vendorId])

  const overall = useMemo(() => {
    const keys = Object.keys(WEIGHTS) as Criterion[]
    if (keys.some((k) => scores[k] === '' || !Number.isFinite(Number(scores[k])))) return null
    return Math.round(keys.reduce((sum, k) => sum + Number(scores[k]) * WEIGHTS[k], 0)) / 100
  }, [scores])

  const submit = async () => {
    setError(null)
    const vendor = vendors.find((v) => v.id === vendorId)
    if (!vendor) return setError('Choose a vendor.')
    for (const k of Object.keys(WEIGHTS) as Criterion[]) {
      const v = Number(scores[k])
      if (scores[k] === '' || !Number.isFinite(v) || v < 0 || v > 100) {
        return setError(`Enter a ${k} score between 0 and 100.`)
      }
    }
    if (form.evaluationPeriodEnd < form.evaluationPeriodStart) return setError('The period ends before it starts.')
    setBusy(true)
    try {
      const saved: any = await vendorService.createEvaluation({
        evaluationDate: isoDay(new Date()),
        evaluationPeriodStart: form.evaluationPeriodStart,
        evaluationPeriodEnd: form.evaluationPeriodEnd,
        evaluationPeriod: form.evaluationPeriod,
        vendorId: vendor.id,
        vendorName: vendor.vendorName,
        vendorCode: vendor.vendorCode,
        vendorCategory: vendor.category,
        qualityScore: Number(scores.quality),
        deliveryScore: Number(scores.delivery),
        priceScore: Number(scores.price),
        responsivenessScore: Number(scores.responsiveness),
        complianceScore: Number(scores.compliance),
        notes: form.notes || undefined,
      })
      onSaved(saved?.evaluationNumber ?? '')
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not save the evaluation.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell
      title="New vendor evaluation"
      subtitle="Saved as a draft; another user approves it before it counts as final."
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Save evaluation"
      busy={busy}
      error={error}
    >
      <label className="block text-sm">
        <span className="text-gray-700">Vendor</span>
        <select
          value={vendorId}
          onChange={(e) => setVendorId(e.target.value)}
          className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
        >
          <option value="">Choose a vendor…</option>
          {vendors.map((v) => (
            <option key={v.id} value={v.id}>
              {v.vendorName} {v.vendorCode ? `(${v.vendorCode})` : ''}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="block text-sm">
          <span className="text-gray-700">Period</span>
          <select
            value={form.evaluationPeriod}
            onChange={(e) => setForm({ ...form, evaluationPeriod: e.target.value as (typeof PERIODS)[number] })}
            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
          >
            {PERIODS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-gray-700">From</span>
          <input
            type="date"
            value={form.evaluationPeriodStart}
            onChange={(e) => setForm({ ...form, evaluationPeriodStart: e.target.value })}
            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="text-gray-700">To</span>
          <input
            type="date"
            value={form.evaluationPeriodEnd}
            onChange={(e) => setForm({ ...form, evaluationPeriodEnd: e.target.value })}
            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
          />
        </label>
      </div>
      {measured && <p className="text-xs text-gray-500">{measured}</p>}
      <div className="grid grid-cols-5 gap-2">
        {(Object.keys(WEIGHTS) as Criterion[]).map((k) => (
          <label key={k} className="block text-sm">
            <span className="text-gray-700 capitalize">
              {k} <span className="text-gray-400">({WEIGHTS[k]}%)</span>
            </span>
            <input
              type="number"
              min={0}
              max={100}
              value={scores[k]}
              onChange={(e) => setScores({ ...scores, [k]: e.target.value })}
              className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </label>
        ))}
      </div>
      <p className="text-sm text-gray-700">
        Weighted score: <span className="font-semibold">{overall === null ? '—' : overall}</span>
      </p>
      <label className="block text-sm">
        <span className="text-gray-700">Notes</span>
        <textarea
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          rows={2}
          className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
        />
      </label>
    </Shell>
  )
}
