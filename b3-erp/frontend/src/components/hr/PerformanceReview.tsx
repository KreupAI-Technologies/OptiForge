'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { HrPerformanceService, type ReviewCycleRow, type ReviewRow } from '@/services/hr-performance.service';
import { ReviewsPanel } from './performance/PerformancePanels';

export type ReviewStatus = 'not-started' | 'self-assessment' | 'manager-review' | 'calibration' | 'completed';
export type Rating = 1 | 2 | 3 | 4 | 5;

export interface PerformanceGoal {
  id: string;
  title: string;
  description: string;
  weight: number;
  selfRating?: Rating;
  managerRating?: Rating;
  status: 'on-track' | 'at-risk' | 'achieved' | 'not-achieved';
}

export interface PerformanceReviewData {
  id: string;
  employeeId: string;
  employeeName: string;
  reviewPeriod: string;
  status: ReviewStatus;
  goals: PerformanceGoal[];
  overallSelfRating?: Rating;
  overallManagerRating?: Rating;
  feedback?: string;
  dueDate: string;
}

/**
 * Live performance reviews: self-assessment, manager review, HR finalisation
 * and acknowledgement on /hr/performance/* (same panel as Performance Management).
 */
export default function PerformanceReview() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [cycles, setCycles] = useState<ReviewCycleRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([HrPerformanceService.reviews(), HrPerformanceService.cycles()]);
      setReviews(r);
      setCycles(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load reviews');
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="bg-gray-900 rounded-lg p-4 space-y-3">
      {error && <p className="text-sm text-red-300">{error}</p>}
      <ReviewsPanel reviews={reviews} cycles={cycles} stage="all" title="Performance Reviews" onChanged={load} />
    </div>
  );
}
