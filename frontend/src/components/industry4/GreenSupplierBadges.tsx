'use client';

import React, { useMemo } from 'react';
import { sustainabilityService } from '@/services/sustainability.service';
import { MasterDataService } from '@/services/master-data.service';
import { n, supplierView, SupplierRecord } from './sustainability-insights';
import { fmt, label, Panel, RecordForm, Stat, num } from './sustainability-ui';
import { today, useRecords } from './useRecords';

const TIERS = ['platinum', 'gold', 'silver', 'bronze', 'standard'];
const TIER_STYLE: Record<string, string> = {
  platinum: 'bg-slate-200 text-slate-900', gold: 'bg-yellow-500 text-black', silver: 'bg-gray-400 text-black', bronze: 'bg-orange-700 text-white', standard: 'bg-gray-700 text-gray-200',
};
const CERTS = ['iso14001', 'iso50001', 'leed', 'energy_star', 'fsc', 'rainforest_alliance', 'fair_trade', 'b_corp', 'carbon_neutral', 'other'];

export interface GreenSupplierBadgesProps {
  className?: string;
}

/** Supplier sustainability profiles (production/sustainability/green-suppliers) with certificate expiry and assessments due. */
export function GreenSupplierBadges({ className = '' }: GreenSupplierBadgesProps) {
  const { rows, loading, error, reload } = useRecords<SupplierRecord>(() => sustainabilityService.getGreenSuppliers() as any);
  const vendors = useRecords<{ id: string; name: string }>(async () =>
    ((await MasterDataService.getVendors()) as any[]).map((x) => ({ id: String(x.id), name: x.name ?? x.vendorName ?? x.companyName ?? x.code ?? String(x.id) })),
  );
  const v = useMemo(() => supplierView(rows, today()), [rows]);
  const vendorNames = (vendors.rows ?? []).map((x) => `${x.name} | ${x.id}`);

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Green suppliers</h2>
          <p className="text-sm text-gray-400">{loading ? 'Loading…' : `${v.suppliers} supplier profiles.`}</p>
        </div>
        {vendorNames.length > 0 && (
          <RecordForm
            title="Add supplier profile"
            fields={[
              { key: 'vendor', label: 'Vendor', type: 'select', options: vendorNames },
              { key: 'tier', label: 'Tier', type: 'select', options: TIERS, initial: 'standard' },
              { key: 'sustainabilityScore', label: 'Overall score (0-100)', type: 'number', required: true },
              { key: 'environmentalScore', label: 'Environmental', type: 'number' },
              { key: 'socialScore', label: 'Social', type: 'number' },
              { key: 'governanceScore', label: 'Governance', type: 'number' },
              { key: 'certType', label: 'Certification', type: 'select', options: ['', ...CERTS] },
              { key: 'certExpiry', label: 'Certificate expiry', type: 'date', initial: '' },
              { key: 'nextAssessmentDate', label: 'Next assessment', type: 'date', initial: '' },
            ]}
            onSubmit={async (f) => {
              const [name, id] = (f.vendor ?? '').split(' | ');
              const score = num(f.sustainabilityScore) ?? 0;
              if (score < 0 || score > 100) throw new Error('Scores are 0 to 100');
              await sustainabilityService.createGreenSupplier({
                vendorId: id, vendorName: name, tier: f.tier, sustainabilityScore: score,
                environmentalScore: num(f.environmentalScore), socialScore: num(f.socialScore), governanceScore: num(f.governanceScore),
                certifications: f.certType ? [{ type: f.certType, name: label(f.certType), certificateNumber: '', issuedBy: '', issuedDate: today(), expiryDate: f.certExpiry || null, verificationUrl: '' }] : [],
                nextAssessmentDate: f.nextAssessmentDate || undefined,
              } as any);
              await reload();
            }}
          />
        )}
      </div>
      {(error || vendors.error) && <p className="rounded bg-red-950 p-2 text-sm text-red-300">{error || `Vendors: ${vendors.error}`}</p>}
      {!loading && !error && v.suppliers === 0 ? (
        <Panel title="No supplier profiles yet"><p className="text-sm text-gray-400">Add a sustainability profile for a vendor to track tiers, scores and certificate expiry.</p></Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat title="Profiles" value={v.suppliers} hint={`${v.preferred} preferred`} />
            <Stat title="Average score" value={fmt(v.avgScore, 1)} tone="text-green-400" />
            <Stat title="Certified" value={v.certified} />
            <Stat title="Certificates expiring (90 d)" value={(v.expiring ?? []).length} tone={(v.expiring ?? []).length ? 'text-yellow-400' : 'text-white'} hint={(v.expired ?? []).length ? `${(v.expired ?? []).length} already expired` : undefined} />
            <Stat title="Assessments due" value={(v.assessmentsDue ?? []).length} tone={(v.assessmentsDue ?? []).length ? 'text-orange-400' : 'text-white'} />
          </div>
          <Panel title="Suppliers by score">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-gray-300">
                <thead className="text-left text-xs text-gray-500">
                  <tr><th className="py-1">Supplier</th><th>Tier</th><th className="text-right">Score</th><th className="text-right">E / S / G</th><th>Certifications</th><th>Next assessment</th></tr>
                </thead>
                <tbody>
                  {(v.list ?? []).map((s) => (
                    <tr key={s.id} className="border-t border-gray-800">
                      <td className="py-1.5">{s.name}{s.preferred ? <span className="ml-1 text-xs text-green-400">preferred</span> : null}</td>
                      <td><span className={`rounded px-2 py-0.5 text-xs ${TIER_STYLE[s.tier] ?? TIER_STYLE.standard}`}>{label(s.tier)}</span></td>
                      <td className="text-right font-semibold">{fmt(n(s.score), 1)}</td>
                      <td className="text-right">{[s.e, s.s, s.g].map((x) => (x === null ? '—' : fmt(x))).join(' / ')}</td>
                      <td className="text-xs">
                        {(s.certifications ?? []).length === 0 ? '—' : (s.certifications ?? []).map((c) => (
                          <span key={c.name} className={`mr-1 rounded px-1.5 py-0.5 ${c.expired ? 'bg-red-900 text-red-200' : 'bg-gray-800'}`}>{c.name}{c.expiry ? ` · ${c.expiry}` : ''}</span>
                        ))}
                      </td>
                      <td className={s.nextAssessment && s.nextAssessment <= today() ? 'text-orange-400' : ''}>{s.nextAssessment ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
