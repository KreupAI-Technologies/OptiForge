import type { PurchaseReturnStatus } from '@/services/purchase-return.service'
import { companyCurrency } from '@/lib/currency';

export const STATUS_STYLE: Record<PurchaseReturnStatus, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  Submitted: 'bg-blue-100 text-blue-700',
  Approved: 'bg-indigo-100 text-indigo-700',
  Rejected: 'bg-red-100 text-red-700',
  Dispatched: 'bg-amber-100 text-amber-800',
  'Received by Vendor': 'bg-amber-100 text-amber-800',
  'Credit Note Received': 'bg-teal-100 text-teal-700',
  Completed: 'bg-green-100 text-green-700',
  Cancelled: 'bg-gray-200 text-gray-500',
}

export const formatMoney = (amount: number | undefined, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || companyCurrency(), maximumFractionDigits: 2 }).format(
    Number(amount ?? 0),
  )

export const formatDay = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-IN') : '—')
