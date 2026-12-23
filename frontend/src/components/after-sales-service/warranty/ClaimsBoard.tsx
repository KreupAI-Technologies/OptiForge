'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, Search } from 'lucide-react';
import { CLAIM_LABEL, CLAIM_TONE, downloadCsv, fmtDate, fmtMoney, WarrantyClaim, warrantyService } from '@/services/warranty.service';
import { CLAIM_ACTION_LABEL, ClaimAction, ClaimActionDialog, claimActions } from './WarrantyDialogs';

const TABS = [
  { key: 'open', label: 'Pending', status: 'submitted,under_review' },
  { key: 'approved', label: 'Approved', status: 'approved' },
  { key: 'done', label: 'Closed / rejected', status: 'closed,rejected' },
  { key: 'all', label: 'All' },
];

/** Warranty claims; the approvals preset is the reviewer's queue of pending claims. */
export function ClaimsBoard({ approvals = false }: { approvals?: boolean }) {
  const [tab, setTab] = useState('open');
  const [rows, setRows] = useState<WarrantyClaim[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ c: WarrantyClaim; action: ClaimAction } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = approvals ? 'submitted,under_review' : TABS.find((t) => t.key === tab)?.status;
      setRows(await warrantyService.claims({ status, search: search.trim() || undefined }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, search, approvals]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{approvals ? 'Claim Approvals' : 'Warranty Claims'}</h1>
          <p className="text-sm text-gray-500">{approvals ? 'Claims waiting for review and a decision' : 'Claims filed against registered warranties'}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/after-sales-service/warranties/active" className={buttonVariants({ variant: 'outline' })}>File a claim from a warranty</Link>
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                'warranty-claims',
                ['Claim', 'Warranty', 'Customer', 'Serial', 'Claimed', 'Covered', 'Approved', 'Status', 'Date'],
                rows.map((c) => [c.claimNumber, c.warrantyNumber, c.customerName, c.serialNumber, c.totalClaimValue, c.coveredAmount, c.approvedAmount, c.status, c.claimDate.slice(0, 10)]),
              )
            }
          >
            <Download /> Export
          </Button>
        </div>
      </div>
      <div className="bg-white border rounded-lg">
        <div className="flex flex-wrap gap-2 items-center p-3 border-b">
          {!approvals &&
            TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} className={`px-3 py-1.5 text-sm rounded-lg ${tab === t.key ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}>{t.label}</button>
            ))}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Claim, warranty, customer, serial…" className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm" />
          </div>
          <Button variant="ghost" size="icon" aria-label="Refresh" onClick={load}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></Button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <DataGrid>
            <thead className="text-gray-600">
              <tr>
                <th>Claim</th>
                <th>Customer / product</th>
                <th>Failure</th>
                <th>Claimed</th>
                <th>Covered</th>
                <th>Approved</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && <tr><td colSpan={8} className="text-center text-gray-500">No claims here.</td></tr>}
              {rows.map((c) => (
                <tr key={c.id} className="border-t align-top">
                  <td>
                    <Link className="text-blue-600 font-medium" href={`/after-sales-service/warranties/claims/${c.id}`}>{c.claimNumber}</Link>
                    <span className="block text-xs text-gray-500">{fmtDate(c.claimDate)} · {c.ageDays} d</span>
                  </td>
                  <td>{c.customerName}<span className="block text-xs text-gray-500">{c.productName} · {c.serialNumber}</span></td>
                  <td className="max-w-xs">{c.issueDescription}</td>
                  <td>{fmtMoney(c.totalClaimValue)}</td>
                  <td>{fmtMoney(c.coveredAmount)}</td>
                  <td>{fmtMoney(c.approvedAmount)}</td>
                  <td><span className={`px-2 py-0.5 rounded text-xs ${CLAIM_TONE[c.status]}`}>{CLAIM_LABEL[c.status]}</span></td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {claimActions(c).map((a) => (
                        <Button variant="outline" size="sm" key={a} onClick={() => setDialog({ c, action: a })}>{CLAIM_ACTION_LABEL[a]}</Button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
      {dialog && (
        <ClaimActionDialog
          action={dialog.action}
          claim={dialog.c}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </div>
  );
}
