'use client';

import { WarrantiesBoard } from '@/components/after-sales-service/warranty/WarrantiesBoard';

export default function ExpiredWarrantiesPage() {
  return (
    <div className="p-3">
      <WarrantiesBoard preset="expired" />
    </div>
  );
}
