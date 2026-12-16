'use client';

import BidBoard from '@/components/sales/rfp/BidBoard';
import { BidStatus } from '@/types/rfp';

export default function ShortlistedBidsPage() {
  return (
    <BidBoard
      title="Shortlisted Bids"
      subtitle="Bids the customer has shortlisted; record the win or the loss"
      stages={[BidStatus.SHORTLISTED]}
    />
  );
}
