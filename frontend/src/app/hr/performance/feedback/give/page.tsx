'use client';

import { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { HrPerformanceService, type FeedbackItem } from '@/services/hr-performance.service';
import { FeedbackCard, GiveFeedbackForm, Notice } from '@/components/hr/performance/FeedbackKit';

export default function Page() {
  const [given, setGiven] = useState<FeedbackItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const load = useCallback(() => {
    HrPerformanceService.feedbackGiven()
      .then(setGiven)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load your feedback'));
  }, []);
  useEffect(() => load(), [load]);

  return (
    <div className="w-full px-3 py-2">
      <div className="mb-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <MessageSquare className="h-6 w-6 text-teal-600" />
          Give Feedback
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Feedback goes only to the colleague you choose. Anonymous feedback hides your name from them. Colleagues&apos; requests for feedback are under Feedback Requests.
        </p>
      </div>
      {ok && <Notice kind="ok">{ok}</Notice>}
      <div className="grid gap-4 lg:grid-cols-2">
        <GiveFeedbackForm
          onSent={(m) => {
            setOk(m);
            load();
          }}
        />
        <div>
          <h2 className="mb-2 text-lg font-semibold text-gray-900">Feedback you gave ({given.length})</h2>
          {error && <Notice kind="error">{error}</Notice>}
          {!error && given.length === 0 && <p className="text-sm text-gray-500">You haven&apos;t given any feedback yet.</p>}
          <div className="space-y-3">
            {given.map((f) => (
              <FeedbackCard key={f.id} f={f} given />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
