'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { GroupBook } from '@/components/finance/books/GroupBook';

function GroupSummary() {
  const group = useSearchParams().get('group');
  return (
    <GroupBook
      key={group ?? 'all'}
      title="Group Summary"
      subtitle="The chart of accounts, group by group, down to the voucher"
      startAt={group}
    />
  );
}

export default function GroupSummaryPage() {
  return (
    <Suspense fallback={null}>
      <GroupSummary />
    </Suspense>
  );
}
