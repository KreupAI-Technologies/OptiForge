'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { ArrowLeft, Plus, Edit, CreditCard, Calendar, Percent, DollarSign, CheckCircle, AlertCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { salesConfigService, PaymentTermsDto } from '@/services/sales-config.service'
import RecordDialog, { Field } from '@/components/sales/RecordDialog'

type PaymentTerm = PaymentTermsDto

const FIELDS = (editing: boolean): Field[] => [
  { key: 'code', label: 'Code', required: true, readOnly: editing, placeholder: 'NET45' },
  { key: 'name', label: 'Name', required: true, placeholder: 'Net 45 Days' },
  { key: 'dueDays', label: 'Due days after invoice', type: 'number', required: true, min: 0, max: 3650, step: 1 },
  { key: 'advancePercent', label: 'Advance %', type: 'number', min: 0, max: 100 },
  { key: 'discountPercent', label: 'Early-payment discount %', type: 'number', min: 0, max: 100 },
  { key: 'discountDays', label: 'Discount if paid within (days)', type: 'number', min: 0, max: 3650, step: 1 },
  { key: 'balanceCondition', label: 'Balance due on', placeholder: 'On delivery', wide: true },
  { key: 'description', label: 'Description', type: 'textarea' },
]

export default function PaymentTermsPage() {
  const router = useRouter()
  const [selectedFilter, setSelectedFilter] = useState('all')

  const [paymentTerms, setPaymentTerms] = useState<PaymentTerm[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialog, setDialog] = useState<{ row?: PaymentTerm } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await salesConfigService.getPaymentTerms();
        if (!cancelled) setPaymentTerms(rows.map((r) => ({
          ...r,
          dueDays: Number(r.dueDays) || 0,
          discountPercent: Number(r.discountPercent) || 0,
          discountDays: Number(r.discountDays) || 0,
          advancePercent: Number(r.advancePercent) || 0,
          balancePercent: Number(r.balancePercent) || 0,
        })));
      } catch (e) {
        if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setPaymentTerms([]); }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey])

  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null)
    try {
      await fn()
      setReloadKey((k) => k + 1)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const filters = ['all', 'active', 'inactive', 'with-discount']

  const filteredTerms = paymentTerms.filter(term => {
    if (selectedFilter === 'all') return true
    if (selectedFilter === 'active') return term.status === 'active'
    if (selectedFilter === 'inactive') return term.status === 'inactive'
    if (selectedFilter === 'with-discount') return term.discountPercent > 0
    return true
  })

  const stats = {
    totalTerms: paymentTerms.filter(t => t.status === 'active').length,
    withDiscount: paymentTerms.filter(t => t.discountPercent > 0 && t.status === 'active').length,
    avgDueDays: paymentTerms.filter(t => t.status === 'active' && t.dueDays > 0).reduce((sum, t) => sum + (Number(t.dueDays) || 0), 0) / (paymentTerms.filter(t => t.status === 'active' && t.dueDays > 0).length || 1),
    totalUsage: paymentTerms.reduce((sum, t) => sum + (Number(t.usageCount) || 0), 0)
  }

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {/* Inline Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Payment Terms</h1>
            <p className="text-sm text-gray-600 mt-1">Configure payment terms and credit policies</p>
          </div>
        </div>
        <Button onClick={() => setDialog({})}>
          <Plus />
          Add Payment Term
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Terms</p>
              <p className="text-xl font-semibold mt-1">{stats.totalTerms}</p>
              <p className="text-xs text-gray-600 mt-1">Payment options</p>
            </div>
            <CreditCard className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">With Discount</p>
              <p className="text-xl font-semibold mt-1">{stats.withDiscount}</p>
              <p className="text-xs text-gray-600 mt-1">Early payment incentives</p>
            </div>
            <Percent className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Due Days</p>
              <p className="text-xl font-semibold mt-1">{Math.round(stats.avgDueDays)}</p>
              <p className="text-xs text-gray-600 mt-1">Average credit period</p>
            </div>
            <Calendar className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Usage</p>
              <p className="text-xl font-semibold mt-1">{(stats.totalUsage ?? 0).toLocaleString('en-IN')}</p>
              <p className="text-xs text-gray-600 mt-1">Orders using these terms</p>
            </div>
            <DollarSign className="h-5 w-5 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex flex-wrap gap-2">
          {filters.map(filter => (
            <button
              key={filter}
              onClick={() => setSelectedFilter(filter)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                selectedFilter === filter
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {filter === 'all' ? 'All Terms' :
               filter === 'with-discount' ? 'With Discount' :
               filter.charAt(0).toUpperCase() + filter.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Payment Terms Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredTerms.map((term) => (
          <div key={term.id} className={`bg-white rounded-lg border-2 ${term.isDefault ? 'border-blue-500' : 'border-gray-200'} `}>
            <div className="p-3">
              {/* Header */}
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-sm text-gray-900">{term.name}</h3>
                    {term.isDefault && (
                      <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 font-mono">{term.code}</p>
                </div>
                <div className="flex items-center gap-2">
                  {term.status === 'active' ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-gray-400" />
                  )}
                </div>
              </div>

              {/* Key Terms */}
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className={`rounded-lg p-3 ${term.dueDays >= 0 ? 'bg-blue-50 border border-blue-200' : 'bg-green-50 border border-green-200'}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar className={`h-5 w-5 ${term.dueDays >= 0 ? 'text-blue-600' : 'text-green-600'}`} />
                    <p className={`text-xs font-medium ${term.dueDays >= 0 ? 'text-blue-700' : 'text-green-700'}`}>
                      {term.dueDays >= 0 ? 'Due Days' : 'Advance'}
                    </p>
                  </div>
                  <p className={`text-xl font-semibold ${term.dueDays >= 0 ? 'text-blue-900' : 'text-green-900'}`}>
                    {Math.abs(term.dueDays)} days
                  </p>
                </div>

                {term.discountPercent > 0 && (
                  <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                    <div className="flex items-center gap-2 mb-2">
                      <Percent className="h-4 w-4 text-gray-400" />
                      <p className="text-xs text-gray-600 font-medium">Discount</p>
                    </div>
                    <p className="text-xl font-semibold text-gray-900">{term.discountPercent}%</p>
                    <p className="text-xs text-gray-600 mt-1">If paid in {term.discountDays} days</p>
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="mb-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <p className="text-sm text-gray-700">{term.description}</p>
              </div>

              {/* Payment split */}
              {term.advancePercent > 0 && (
                <div className="mb-2 grid grid-cols-2 gap-2">
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                    <p className="text-xs text-purple-700 mb-1">Advance</p>
                    <p className="font-semibold text-purple-900">{term.advancePercent}%</p>
                  </div>
                  <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
                    <p className="text-xs text-orange-700 mb-1">Balance</p>
                    <p className="font-semibold text-orange-900">{term.balancePercent}%{term.balanceCondition ? ` ${(term.balanceCondition ?? '').toLowerCase()}` : ''}</p>
                  </div>
                </div>
              )}

              {/* Usage Stats */}
              <div className="mb-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-blue-700 font-medium">Usage Count</p>
                  <p className="font-semibold text-blue-900">{(term.usageCount ?? 0).toLocaleString('en-IN')} orders</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setDialog({ row: term })} className="flex-1">
                  <Edit />
                  Edit
                </Button>
                {!term.isDefault && (
                  <Button variant="outline" onClick={() => act(() => salesConfigService.setDefaultPaymentTerms(term.id))}>
                    Set Default
                  </Button>
                )}
                <button onClick={() => act(() => salesConfigService.updatePaymentTerms(term.id, { status: term.status === 'active' ? 'inactive' : 'active' }))} className={`px-4 py-2 rounded-lg ${
                  term.status === 'active'
                    ? 'bg-red-100 text-red-700 hover:bg-red-200'
                    : 'bg-green-100 text-green-700 hover:bg-green-200'
                }`}>
                  {term.status === 'active' ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTerms.length === 0 && (
        <div className="text-center py-6">
          <CreditCard className="h-5 w-5 text-gray-400 mb-2" />
          <p className="text-gray-600">No payment terms found matching your criteria</p>
        </div>
      )}
      {actionError && <p className="mt-2 text-sm text-red-600">{actionError}</p>}
      {dialog && (
        <RecordDialog
          title={dialog.row ? `Edit ${dialog.row.name}` : 'New payment terms'}
          fields={FIELDS(Boolean(dialog.row))}
          initial={dialog.row ?? { dueDays: 30 }}
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            if (dialog.row) await salesConfigService.updatePaymentTerms(dialog.row.id, values)
            else await salesConfigService.createPaymentTerms(values)
            setDialog(null)
            setReloadKey((k) => k + 1)
          }}
        />
      )}
    </div>
  )
}
