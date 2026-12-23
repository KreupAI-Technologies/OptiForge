'use client'

import { buttonVariants } from '@/components/ui/button';
import Link from 'next/link'
import { AlertCircle, ArrowRight, Loader2, RefreshCw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

/**
 * Shared frame for the live portfolio tabs on projects/advanced-features:
 * loading, error-with-retry and empty states, plus a link to the full screen.
 */
export function LiveTabShell(props: {
  title: string
  description: string
  href: string
  hrefLabel: string
  loading: boolean
  error: string | null
  empty: boolean
  emptyText: string
  onRetry: () => void
  children: ReactNode
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">{props.title}</h2>
          <p className="text-sm text-gray-600">{props.description}</p>
        </div>
        <Link
          href={props.href}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {props.hrefLabel} <ArrowRight />
        </Link>
      </div>
      {props.loading ? (
        <div className="flex items-center gap-2 rounded-lg bg-white p-3 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : props.error ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" /> {props.error}
          </span>
          <button onClick={props.onRetry} className="inline-flex items-center gap-1 font-medium hover:underline">
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        </div>
      ) : props.empty ? (
        <div className="rounded-lg bg-white p-3 text-center text-sm text-gray-500">{props.emptyText}</div>
      ) : (
        props.children
      )}
    </div>
  )
}

export function StatCard({ label, value, tone = 'text-gray-900' }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg border border-gray-100 bg-white p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-xl font-semibold ${tone}`}>{value}</p>
    </div>
  )
}

export function useLoader<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    load()
      .then((d) => { if (!cancelled) setData(d) })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps])
  return { data, loading, error, retry: () => setTick((t) => t + 1) }
}

export const money = (n: number) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0)
