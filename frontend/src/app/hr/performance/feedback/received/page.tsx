'use client';

import { useEffect, useMemo, useState } from 'react';
import { Inbox } from 'lucide-react';
import { HrPerformanceService, type FeedbackItem } from '@/services/hr-performance.service';
import { FeedbackCard, Notice, TYPE_META, categoryLabel } from '@/components/hr/performance/FeedbackKit';

export default function Page() {
  const [rows, setRows] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState('all');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    HrPerformanceService.feedbackReceived()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load feedback'))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => Array.from(new Set(rows.map((r) => r.category))).sort(), [rows]);
  const shown = rows.filter((r) => (type === 'all' || r.type === type) && (category === 'all' || r.category === category));
  const count = (t: string) => rows.filter((r) => r.type === t).length;

  return (
    <div className="w-full px-3 py-2">
      <div className="mb-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <Inbox className="h-6 w-6 text-teal-600" />
          Feedback Received
        </h1>
        <p className="mt-1 text-sm text-gray-600">Feedback colleagues sent you. Only you see this list; anonymous senders are not shown.</p>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="text-sm text-gray-600">Total</div>
          <div className="mt-1 text-2xl font-bold text-gray-900">{rows.length}</div>
        </div>
        {(Object.keys(TYPE_META) as Array<keyof typeof TYPE_META>).map((t) => (
          <div key={t} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="text-sm text-gray-600">{TYPE_META[t].label}</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{count(t)}</div>
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-3">
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Type">
          <option value="all">All types</option>
          {(Object.keys(TYPE_META) as Array<keyof typeof TYPE_META>).map((t) => (
            <option key={t} value={t}>
              {TYPE_META[t].label}
            </option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" aria-label="Category">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>
      </div>
      {loading && <Notice kind="info">Loading…</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!loading && !error && rows.length === 0 && <p className="text-sm text-gray-500">No feedback yet. You can ask colleagues for feedback under Feedback Requests.</p>}
      <div className="space-y-3">
        {shown.map((f) => (
          <FeedbackCard key={f.id} f={f} />
        ))}
      </div>
    </div>
  );
}
