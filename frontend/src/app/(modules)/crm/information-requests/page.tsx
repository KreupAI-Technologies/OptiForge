'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { InformationRequestsBoard } from '@/components/crm/information-requests/InformationRequestsBoard';

function Board() {
  const params = useSearchParams();
  return <InformationRequestsBoard initialId={params.get('id')} />;
}

export default function InformationRequestsPage() {
  return (
    <div className="p-3">
      <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}>
        <Board />
      </Suspense>
    </div>
  );
}
