'use client';

import PpeBoard from '@/components/hr/safety/PpeBoard';

export default function PPEIssuancePage() {
  return (
    <PpeBoard
      view="issuance"
      title="PPE Issuance"
      subtitle="Issue protective equipment to employees from the store; each issue is numbered and comes out of stock"
    />
  );
}
