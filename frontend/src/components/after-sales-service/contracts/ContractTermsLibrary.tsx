'use client';

import { buttonVariants } from '@/components/ui/button';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { contractService, ServiceContract } from '@/services/service-contract.service';
import { fmtMoney, humanise } from '@/services/warranty.service';

/**
 * Contract terms in use: for every contract type and coverage, the typical
 * price, visits and response times, and the inclusions and exclusions used
 * across the company's contracts. New contracts start from "Use as template".
 */
export function ContractTermsLibrary() {
  const [rows, setRows] = useState<ServiceContract[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    contractService.list().then(setRows).catch((e) => setError(e.message));
  }, []);

  const groups = useMemo(() => {
    const m = new Map<string, ServiceContract[]>();
    for (const c of rows) {
      const k = `${c.contractType}|${c.coverageType}`;
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / (xs.length || 1)) : null);
    return [...m.entries()].map(([k, list]) => {
      const [type, coverage] = k.split('|');
      const count = (key: 'inclusions' | 'exclusions') => {
        const t = new Map<string, number>();
        for (const c of list) for (const x of c[key] ?? []) t.set(x, (t.get(x) ?? 0) + 1);
        return [...t.entries()].sort((a, b) => b[1] - a[1]);
      };
      const latest = [...list].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
      return {
        type,
        coverage,
        contracts: list.length,
        avgValue: avg(list.map((c) => Number(c.contractValue))),
        avgVisits: avg(list.filter((c) => c.visitsIncluded != null).map((c) => c.visitsIncluded!)),
        avgResponse: avg(list.filter((c) => c.responseTimeHours != null).map((c) => c.responseTimeHours!)),
        inclusions: count('inclusions'),
        exclusions: count('exclusions'),
        latest,
      };
    });
  }, [rows]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Contract Terms</h1>
          <p className="text-sm text-gray-500">Terms in use across contracts, by type and coverage. SLA times per priority live in the SLA policies.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/after-sales-service/service-requests/sla-dashboard" className={buttonVariants({ variant: 'outline' })}>SLA policies</Link>
          <Link href="/after-sales-service/service-contracts/add" className={buttonVariants()}>New contract</Link>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {groups.length === 0 && !error && <p className="text-sm text-gray-500">No contracts yet: terms appear here once contracts exist.</p>}
      <div className="grid md:grid-cols-2 gap-2">
        {groups.map((g) => (
          <div key={`${g.type}-${g.coverage}`} className="bg-white border rounded-lg p-3 space-y-2">
            <div className="flex justify-between">
              <h2 className="font-semibold">{humanise(g.type).toUpperCase()} · {humanise(g.coverage)}</h2>
              <span className="text-xs text-gray-500">{g.contracts} contract(s)</span>
            </div>
            <p className="text-sm text-gray-600">
              Typical value {g.avgValue != null ? fmtMoney(g.avgValue) : '-'} · {g.avgVisits ?? '-'} visits · response {g.avgResponse ?? '-'} h
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="font-medium">Inclusions</p><ul className="list-disc ml-5">{g.inclusions.slice(0, 8).map(([x, n]) => <li key={x}>{x} <span className="text-gray-400">×{n}</span></li>)}</ul></div>
              <div><p className="font-medium">Exclusions</p><ul className="list-disc ml-5">{g.exclusions.slice(0, 8).map(([x, n]) => <li key={x}>{x} <span className="text-gray-400">×{n}</span></li>)}</ul></div>
            </div>
            <Link href={`/after-sales-service/service-contracts/view/${g.latest.id}`} className="text-sm text-blue-600">Latest: {g.latest.contractNumber}</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
