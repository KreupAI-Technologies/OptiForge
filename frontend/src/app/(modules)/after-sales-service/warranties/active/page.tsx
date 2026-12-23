'use client';

import { WarrantiesBoard } from '@/components/after-sales-service/warranty/WarrantiesBoard';

export default function ActiveWarrantiesPage() {
  return (
    <div className="p-3">
      <WarrantiesBoard preset="active" />
    </div>
  );
}
