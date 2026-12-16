'use client';

import BidBoard from '@/components/sales/rfp/BidBoard';
import { BidStatus } from '@/types/rfp';

export default function SubmittedBidsPage() {
  return (
    <BidBoard
      title="Submitted Bids"
      subtitle="Approved responses ready to send, and bids awaiting the customer's decision"
      stages={[BidStatus.SUBMITTED]}
      includeReady
    />
  );
}
