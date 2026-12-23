'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import PriceListForm from '@/components/estimation/PriceListForm';
import { emptyPriceList, toPayload } from '@/components/estimation/price-list-form';
import { estimationPriceListService } from '@/services/estimation-price-list.service';

export default function AddPriceListPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="p-3 space-y-2 max-w-4xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">New price list</h1>
          <p className="text-sm text-gray-600">A named set of prices for a customer segment and period.</p>
        </div>
      </div>
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}
      <PriceListForm
        initial={emptyPriceList()}
        submitLabel="Create price list"
        saving={saving}
        onCancel={() => router.push('/estimation/pricing')}
        onSubmit={async (values) => {
          setSaving(true);
          setError(null);
          try {
            const created = await estimationPriceListService.create('', toPayload(values));
            router.push(`/estimation/pricing/view/${created.id}`);
          } catch (err: any) {
            setError(err?.response?.data?.message ?? err?.message ?? 'Failed to create the price list');
            setSaving(false);
          }
        }}
      />
    </div>
  );
}
