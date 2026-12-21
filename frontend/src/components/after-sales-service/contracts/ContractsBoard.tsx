'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import {
  CONTRACT_STATE_LABEL,
  CONTRACT_STATE_TONE,
  contractService,
  ContractStats,
  ServiceContract,
} from '@/services/service-contract.service';
import { downloadCsv, fmtDate, fmtMoney, humanise } from '@/services/warranty.service';
import {
  CONTRACT_ACTION_LABEL,
  CONTRACT_INSTANT,
  ContractAction,
  ContractActionDialog,
  contractActions,
  runContractInstant,
} from './ContractDialogs';

export type ContractPreset = 'all' | 'active' | 'expiring' | 'renewals';
const PRESETS: Record<ContractPreset, { title: string; subtitle: string; state?: string }> = {
  all: { title: 'Service Contracts', subtitle: 'AMC / CMC contracts with their visits and payments' },
  active: { title: 'Active Contracts', subtitle: 'In force or suspended', state: 'active,expiring,suspended' },
  expiring: { title: 'Expiring Contracts', subtitle: 'Ending within the reminder window, or already ended', state: 'expiring,expired' },
  renewals: { title: 'Contract Renewals', subtitle: 'Due for renewal, and renewal drafts waiting for activation', state: 'expiring,expired,draft' },
};

/** Service contract list with state, visits, money and the actions on each row. */
export function ContractsBoard({ preset = 'all' }: { preset?: ContractPreset }) {
  const p = PRESETS[preset];
  const [rows, setRows] = useState<ServiceContract[]>([]);
  const [stats, setStats] = useState<ContractStats | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ c: ServiceContract; action: ContractAction } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s] = await Promise.all([contractService.list({ state: p.state, search: search.trim() || undefined }), contractService.statistics()]);
      setRows(preset === 'renewals' ? list.filter((c) => c.renewalDue || (c.state === 'draft' && c.renewedFromId)) : list);
      setStats(s);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [p.state, search, preset]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (c: ServiceContract, a: ContractAction) => {
    if (!CONTRACT_INSTANT.includes(a)) return setDialog({ c, action: a });
    try {
      await runContractInstant(c, a);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{p.title}</h1>
          <p className="text-sm text-gray-500">{p.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              downloadCsv(
                'service-contracts',
                ['Contract', 'Customer', 'Type', 'Coverage', 'Start', 'End', 'Total', 'Paid', 'Visits used', 'State'],
                rows.map((c) => [c.contractNumber, c.customerName, c.contractType, c.coverageType, c.startDate.slice(0, 10), c.endDate.slice(0, 10), c.totalAmount, c.amountPaid, c.visitsUsed, c.state]),
              )
            }
            className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/after-sales-service/service-contracts/add" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white inline-flex items-center gap-1"><Plus className="h-4 w-4" /> New contract</Link>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            ['Active', stats.active],
            ['Expiring', stats.expiring],
            ['Renewals due', stats.renewalsDue],
            ['Live value', fmtMoney(stats.liveValue)],
            ['Outstanding', fmtMoney(stats.outstanding)],
          ].map(([k, v]) => (
            <div key={String(k)} className="bg-white border rounded-lg p-3"><p className="text-xs text-gray-500">{k}</p><p className="text-lg font-semibold">{v}</p></div>
          ))}
        </div>
      )}
      <div className="bg-white border rounded-lg">
        <div className="flex gap-2 p-3 border-b">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Contract or customer…" className="w-full pl-8 pr-3 py-2 text-sm border rounded-lg" />
          </div>
          <button aria-label="Refresh" onClick={load} className="p-2 border rounded-lg"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Contract</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Type / coverage</th>
                <th className="px-3 py-2">Period</th>
                <th className="px-3 py-2">Visits</th>
                <th className="px-3 py-2">Value / due</th>
                <th className="px-3 py-2">State</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-gray-500">No contracts here.</td></tr>}
              {rows.map((c) => (
                <tr key={c.id} className="border-t align-top">
                  <td className="px-3 py-2"><Link className="text-blue-600 font-medium" href={`/after-sales-service/service-contracts/view/${c.id}`}>{c.contractNumber}</Link></td>
                  <td className="px-3 py-2">{c.customerName}</td>
                  <td className="px-3 py-2 uppercase text-xs">{humanise(c.contractType)}<span className="block normal-case text-gray-500">{humanise(c.coverageType)}</span></td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(c.startDate)} - {fmtDate(c.endDate)}{c.daysLeft != null && c.daysLeft >= 0 && <span className="block text-xs text-gray-500">{c.daysLeft} days left</span>}</td>
                  <td className="px-3 py-2">{c.visitsUsed}{c.visitsIncluded != null ? ` / ${c.visitsIncluded}` : ''}</td>
                  <td className="px-3 py-2">{fmtMoney(c.totalAmount)}{c.outstanding > 0 && <span className="block text-xs text-red-600">{fmtMoney(c.outstanding)} due</span>}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded text-xs ${CONTRACT_STATE_TONE[c.state]}`}>{CONTRACT_STATE_LABEL[c.state]}</span></td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {contractActions(c).slice(0, 2).map((a) => (
                        <button key={a} onClick={() => act(c, a)} className="px-2 py-1 text-xs rounded border hover:bg-gray-50">{CONTRACT_ACTION_LABEL[a]}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {dialog && (
        <ContractActionDialog
          action={dialog.action}
          contract={dialog.c}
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
