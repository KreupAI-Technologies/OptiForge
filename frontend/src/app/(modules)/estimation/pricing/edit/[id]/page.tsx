'use client';

import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import PriceListForm from '@/components/estimation/PriceListForm';
import { toFormValues, toPayload, type PriceListFormValues } from '@/components/estimation/price-list-form';
import { estimationPriceListService } from '@/services/estimation-price-list.service';

export default function EditPriceListPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const [initial, setInitial] = useState<PriceListFormValues | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const p = await estimationPriceListService.findOne('', id);
        if (!cancelled) setInitial(toFormValues(p));
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message ?? err?.message ?? 'Failed to load the price list');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="p-3 space-y-2 max-w-4xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-semibold text-gray-900">Edit price list</h1>
      </div>
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}
      {loading && <p className="text-sm text-gray-600">Loading…</p>}
      {initial && (
        <PriceListForm
          initial={initial}
          submitLabel="Save changes"
          saving={saving}
          onCancel={() => router.push(`/estimation/pricing/view/${id}`)}
          onSubmit={async (values) => {
            setSaving(true);
            setError(null);
            try {
              await estimationPriceListService.update('', id, toPayload(values));
              router.push(`/estimation/pricing/view/${id}`);
            } catch (err: any) {
              setError(err?.response?.data?.message ?? err?.message ?? 'Failed to save');
              setSaving(false);
            }
          }}
        />
      )}
    </div>
  );
}
