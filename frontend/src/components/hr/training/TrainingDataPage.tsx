'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  HrTrainingService,
  type TrainingBatch,
  type TrainingEnrollment,
  type TrainingProgram,
} from '@/services/hr-training.service';

export interface TrainingData {
  programs: TrainingProgram[];
  batches: TrainingBatch[];
  enrollments: TrainingEnrollment[];
  refresh: () => Promise<void>;
}

/** Dark page frame that loads programs, batches and enrolments for the training sub-pages. */
export function TrainingDataPage({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: (data: TrainingData) => React.ReactNode;
}) {
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [batches, setBatches] = useState<TrainingBatch[]>([]);
  const [enrollments, setEnrollments] = useState<TrainingEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [p, b, e] = await Promise.all([HrTrainingService.programs(), HrTrainingService.batches(), HrTrainingService.enrollments()]);
      setPrograms(p);
      setBatches(b);
      setEnrollments(e);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load training data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="min-h-screen  p-3 space-y-2">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
        <p className="text-gray-600">{subtitle}</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {loading ? <p className="text-sm text-gray-600">Loading…</p> : children({ programs, batches, enrollments, refresh })}
    </div>
  );
}
