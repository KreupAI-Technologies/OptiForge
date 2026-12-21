'use client';

import BidBoard from '@/components/sales/rfp/BidBoard';
import { BidStatus } from '@/types/rfp';

export default function BidOutcomesPage() {
  return (
    <BidBoard
      title="Bid Outcomes"
      subtitle="Won bids with their sales orders, and lost or declined bids with the reasons"
      stages={[BidStatus.WON, BidStatus.LOST, BidStatus.NO_BID]}
    />
  );
}
