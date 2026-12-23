'use client';

import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Copy, Edit, Power, Trash2 } from 'lucide-react';
import { estimationPriceListService, type PriceList } from '@/services/estimation-price-list.service';
import { toFormValues, toPayload } from '@/components/estimation/price-list-form';

const statusClass: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  draft: 'bg-gray-100 text-gray-700',
  inactive: 'bg-yellow-100 text-yellow-800',
  expired: 'bg-red-100 text-red-800',
};
const day = (v?: string | null) => (v ? String(v).slice(0, 10) : '—');
const cap = (s?: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—');

export default function ViewPriceListPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const [p, setP] = useState<PriceList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const msg = (err: any, fallback: string) => err?.response?.data?.message ?? err?.message ?? fallback;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setP(await estimationPriceListService.findOne('', id));
    } catch (err) {
      setError(msg(err, 'Failed to load the price list'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(msg(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="p-3 text-sm text-gray-600">Loading…</div>;

  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/estimation/pricing')} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">{p?.priceListName ?? 'Price list'}</h1>
            {p && <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-xs font-semibold ${statusClass[p.status] ?? statusClass.draft}`}>{cap(p.status)}</span>}
          </div>
        </div>
        {p && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const next = p.status === 'active' ? 'inactive' : 'active';
                  if (next === 'active' && !p.effectiveFrom) throw new Error('Set an effective-from date before activating');
                  setP(await estimationPriceListService.update('', id, { status: next }));
                }, 'Failed to change the status')
              }
            >
              <Power /> {p.status === 'active' ? 'Deactivate' : 'Activate'}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const copy = await estimationPriceListService.create('', {
                    ...toPayload(toFormValues(p)),
                    priceListName: `${p.priceListName} (copy)`,
                    status: 'draft',
                  });
                  router.push(`/estimation/pricing/edit/${copy.id}`);
                }, 'Failed to duplicate')
              }
            >
              <Copy /> Duplicate
            </Button>
            <Button onClick={() => router.push(`/estimation/pricing/edit/${id}`)}>
              <Edit /> Edit
            </Button>
            {!confirmDelete ? (
              <Button variant="outline" onClick={() => setConfirmDelete(true)} className="text-red-700">
                <Trash2 /> Delete
              </Button>
            ) : (
              <span className="flex items-center gap-2 text-sm">
                Delete this price list?
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await estimationPriceListService.delete('', id);
                      router.push('/estimation/pricing');
                    }, 'Failed to delete')
                  }
                >
                  Delete
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>Keep</Button>
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {p && (
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <dl className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
            {[
              ['Type', cap(p.priceType)],
              ['Customer segment', p.customerSegment || '—'],
              ['Currency', p.currency],
              ['Effective from', day(p.effectiveFrom)],
              ['Effective to', day(p.effectiveTo)],
              ['Items', String(p.totalItems ?? 0)],
              ['Average margin', p.averageMargin ? `${Number(p.averageMargin).toFixed(1)}%` : '—'],
              ['Last updated', p.updatedAt ? dateTimeText(p.updatedAt, 'en-IN') : '—'],
              ['Created', p.createdAt ? dateTimeText(p.createdAt, 'en-IN') : '—'],
            ].map(([k, val]) => (
              <div key={k}>
                <dt className="text-gray-500">{k}</dt>
                <dd className="font-medium text-gray-900">{val}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 pt-3 border-t border-gray-100 text-sm">
            <p className="text-gray-500">Description</p>
            <p className="text-gray-900 whitespace-pre-line">{p.description || '—'}</p>
          </div>
        </div>
      )}
    </div>
  );
}
