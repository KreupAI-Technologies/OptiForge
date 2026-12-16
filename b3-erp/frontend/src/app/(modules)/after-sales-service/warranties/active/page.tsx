'use client';

import { WarrantiesBoard } from '@/components/after-sales-service/warranty/WarrantiesBoard';

export default function ActiveWarrantiesPage() {
  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <WarrantiesBoard preset="active" />
    </div>
  );
}
