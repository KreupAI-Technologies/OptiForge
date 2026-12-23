import { Suspense } from 'react';
import CandidatesBoard from '@/components/hr/recruitment/CandidatesBoard';

export default function CandidatesPage() {
  return (
    <Suspense fallback={<div className="p-3 text-gray-500">Loading…</div>}>
      <CandidatesBoard />
    </Suspense>
  );
}
