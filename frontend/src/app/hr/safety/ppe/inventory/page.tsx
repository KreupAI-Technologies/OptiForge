'use client';

import PpeBoard from '@/components/hr/safety/PpeBoard';

export default function PPEInventoryPage() {
  return (
    <PpeBoard
      view="inventory"
      title="PPE Inventory"
      subtitle="Stock on hand per item, goods received and reorder levels; stock moves only through receipts, issues and returns"
    />
  );
}
