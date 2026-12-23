'use client';

import EncashmentBoard from '@/components/hr/leave/EncashmentBoard';

export default function Page() {
  return (
    <div className="p-3 space-y-2">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Encashment Approval
        </h1>
        <p className="text-gray-600 mt-1">Approve or reject submitted requests level by level, then record the payout.</p>
      </div>
      <EncashmentBoard view="approval" />
    </div>
  );
}
