'use client';

import { DataGrid } from '@/components/data-grid';
import { buttonVariants } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  FileText,
  Plus,
  Loader2,
  AlertCircle,
  ScrollText,
  PlayCircle,
  CheckSquare,
  LayoutTemplate,
} from 'lucide-react';
import { cpqContractService, type Contract } from '@/services/cpq/cpq-contract.service';

const childLinks = [
  { href: '/cpq/contracts/generate', name: 'Generate Contract', description: 'Create a contract from a template', icon: FileText, color: 'bg-blue-500' },
  { href: '/cpq/contracts/templates', name: 'Templates', description: 'Manage reusable contract templates', icon: LayoutTemplate, color: 'bg-purple-500' },
  { href: '/cpq/contracts/clauses', name: 'Clause Library', description: 'Reusable legal clauses', icon: ScrollText, color: 'bg-indigo-500' },
  { href: '/cpq/contracts/approvals', name: 'Approvals', description: 'Contracts awaiting approval', icon: CheckSquare, color: 'bg-orange-500' },
  { href: '/cpq/contracts/execution', name: 'Execution', description: 'Signature and execution tracking', icon: PlayCircle, color: 'bg-green-500' },
];

function statusColor(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'active' || s === 'executed') return 'bg-green-100 text-green-700 border-green-200';
  if (s.includes('pending')) return 'bg-yellow-100 text-yellow-700 border-yellow-200';
  if (s === 'draft') return 'bg-gray-100 text-gray-700 border-gray-200';
  if (s === 'expired' || s === 'terminated') return 'bg-red-100 text-red-700 border-red-200';
  return 'bg-blue-100 text-blue-700 border-blue-200';
}

export default function CPQContractsPage() {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await cpqContractService.findAllContracts();
        if (!cancelled) setContracts(Array.isArray(data) ? data : []);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load contracts');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="p-3">
      <div className="mb-2 flex justify-between items-center">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Contracts</h2>
          <p className="text-sm text-gray-600 mt-1">Manage contract lifecycle from generation to execution</p>
        </div>
        <Link
          href="/cpq/contracts/generate"
          className={buttonVariants()}
        >
          <Plus />
          New Contract
        </Link>
      </div>

      {/* Child hub links */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 mb-2">
        {childLinks.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className="group bg-white rounded-lg border border-gray-200 p-3 flex items-start gap-3"
            >
              <div className="flex-shrink-0 text-gray-400">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 group-hover:text-blue-600">{link.name}</h3>
                <p className="text-xs text-gray-600">{link.description}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Contracts list */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">All Contracts</h3>
        </div>

        {error && (
          <div className="m-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-gray-500 p-3">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Loading contracts…</span>
          </div>
        ) : contracts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <FileText className="h-5 w-5 text-gray-300 mb-2" />
            <p className="text-gray-500 text-sm">No contracts found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Contract #</th>
                  <th>Title</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Value</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {contracts.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium text-blue-600"><Link href={`/cpq/contracts/${c.id}`} className="hover:underline">{c.contractNumber}</Link></td>
                    <td className="text-gray-600">{c.name}</td>
                    <td className="text-gray-600">{c.customerName}</td>
                    <td className="text-gray-600 capitalize">{(c.contractType ?? '').replace(/_/g, ' ')}</td>
                    <td className="text-gray-900">
                      {c.currency} {Number(c.totalValue || 0).toLocaleString()}
                    </td>
                    <td>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium border ${statusColor(c.status)}`}>
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    </div>
  );
}
