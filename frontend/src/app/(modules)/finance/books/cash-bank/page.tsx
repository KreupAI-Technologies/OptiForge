'use client';

import { GroupBook } from '@/components/finance/books/GroupBook';

export default function CashBankBookPage() {
  return <GroupBook title="Cash and Bank Book" subtitle="Every cash and bank account with its movement" scope="cash" />;
}
