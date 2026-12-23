'use client';

import EncashmentRules from '@/components/hr/leave/EncashmentRules';

export default function Page() {
  return (
    <div className="p-3 space-y-2">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Encashment Approval Workflow
        </h1>
        <p className="text-gray-600 mt-1">Amount bands and the approval levels each needs.</p>
      </div>
      <EncashmentRules />
    </div>
  );
}
