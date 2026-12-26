'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { dateText } from '@/lib/date-text';
import { BooksService, type SavedVoucher, type Voucher } from '@/services/books.service';
import { bookAmount } from './book-amounts';

const hrefOf = (v: Voucher) => (v.kind === 'payment' ? `/finance/payments/view/${v.id}` : `/finance/journal/${v.id}`);
const outside = (v: Voucher) => v.nature === 'Optional' || v.nature === 'Memorandum';

/** Vouchers as a day book prints them. With `onChange`, the ones outside the books can be approved or made regular. */
export function VoucherTable({
  vouchers,
  currency,
  empty,
  onChange,
}: {
  vouchers: Voucher[];
  currency: string;
  empty: string;
  onChange?: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (v: Voucher, work: (id: string) => Promise<SavedVoucher>) => {
    setBusy(v.id);
    try {
      const saved = await work(v.id);
      toast({ title: `Voucher ${saved.voucherNumber}`, description: saved.message });
      onChange?.();
    } catch (e) {
      toast({ title: `Voucher ${v.voucherNumber}`, description: (e as Error).message, variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <DataGrid>
        <thead>
          <tr>
            <th>Date</th>
            <th>Particulars</th>
            <th>Voucher type</th>
            <th>Voucher no.</th>
            <th>Reference</th>
            {onChange && <th>Kind</th>}
            {onChange && <th>Status</th>}
            <th className="text-right">Amount</th>
            {onChange && <th className="text-right">Action</th>}
          </tr>
        </thead>
        <tbody>
          {vouchers.map((v) => (
            <tr key={v.id}>
              <td className="whitespace-nowrap">{dateText(v.date)}</td>
              <td>
                <div>{v.particulars}</div>
                {v.narration && <div className="text-xs text-gray-500">{v.narration}</div>}
              </td>
              <td>{v.voucherType}</td>
              <td className="whitespace-nowrap">
                <Link href={hrefOf(v)} className="text-primary-700 hover:underline">
                  {v.voucherNumber}
                </Link>
              </td>
              <td>{v.reference}</td>
              {onChange && <td>{v.nature}</td>}
              {onChange && <td>{v.status}</td>}
              <td className="text-right tabular-nums">{bookAmount(v.amount, currency)}</td>
              {onChange && (
                <td className="text-right">
                  {outside(v) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => act(v, BooksService.makeRegular)}
                    >
                      Make regular
                    </Button>
                  ) : v.nature === 'Post-dated' && v.status === 'Approved' ? (
                    <span className="text-xs text-gray-500">Enters on its date</span>
                  ) : (
                    <Button size="sm" disabled={busy !== null} onClick={() => act(v, BooksService.approveVoucher)}>
                      {v.status === 'Approved' ? 'Enter in books' : 'Approve'}
                    </Button>
                  )}
                </td>
              )}
            </tr>
          ))}
          {!vouchers.length && (
            <tr>
              <td colSpan={onChange ? 9 : 6} className="text-gray-500">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </DataGrid>
    </div>
  );
}
