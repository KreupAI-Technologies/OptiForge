'use client';

import ReturnsBoard from '@/components/sales/returns/ReturnsBoard';

export default function ReturnReplacementsPage() {
  return (
    <ReturnsBoard
      title="Return Replacements"
      subtitle="Returns settled by sending replacement goods at no charge"
      resolution="replacement"
    />
  );
}
