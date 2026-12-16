'use client';

import ManagementBoard from '@/components/hr/safety/ManagementBoard';

export default function SafetyPoliciesPage() {
  return (
    <ManagementBoard
      view="policies"
      title="Safety Policies"
      subtitle="Versioned safety policies: drafted, published by someone other than the author, acknowledged by staff and reviewed on a cycle"
    />
  );
}
