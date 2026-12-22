'use client';

import { dateTimeText } from '@/lib/date-text';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Edit2, Power, Star, Trash2, Truck } from 'lucide-react';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';
import { gpsTrackingService, type LogisticsShipment } from '@/services/gps-tracking.service';
import { logisticsInsightsService, type CarrierPerformance } from '@/services/logistics-insights.service';
import { carrierActivity } from '@/components/logistics/logistics-insights';

type Tab = 'overview' | 'shipments' | 'performance' | 'activity';
type Rec = Record<string, unknown>;

const str = (v: unknown) => (v == null || v === '' ? '—' : Array.isArray(v) ? (v.length ? v.join(', ') : '—') : String(v));
const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString() : '—');
const yes = (v: unknown) => (v ? 'Yes' : 'No');

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className="font-medium text-gray-900">{str(value)}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm">
      <h3 className="mb-3 font-semibold text-gray-900">{title}</h3>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">{children}</div>
    </div>
  );
}

export default function ViewCarrierPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = use(paramsPromise);
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, retry } = useLoader<{ carrier: Rec; perf: CarrierPerformance; shipments: LogisticsShipment[] }>(async () => {
    const [carrier, perf, shipments] = await Promise.all([
      logisticsInsightsService.carrier(id),
      logisticsInsightsService.carrierPerformance(id),
      gpsTrackingService.shipments({ transportCompanyId: id }),
    ]);
    return { carrier, perf, shipments };
  }, [id]);

  const c = data?.carrier ?? null;
  const perf = data?.perf;
  const shipments = data?.shipments ?? [];
  const active = c?.status === 'Active';

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
    } catch (e: any) {
      setActionError(e?.response?.data?.message ?? e?.message ?? 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const remove = () => run(async () => {
    await logisticsInsightsService.deleteCarrier(id);
    router.push('/logistics/carriers');
  });
  const toggle = () => run(async () => {
    await logisticsInsightsService.setCarrierActive(id, !active);
    retry();
  });

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/logistics/carriers')} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <Truck className="h-7 w-7 text-orange-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{c ? str(c.companyName) : 'Carrier'}</h1>
            {c && <p className="text-sm text-gray-500">{str(c.companyCode)} · {str(c.companyType)} · {str(c.status)}</p>}
          </div>
        </div>
        {c && (
          <div className="flex items-center gap-2">
            <button onClick={toggle} disabled={busy || c.status === 'Blacklisted'} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
              <Power className="h-4 w-4" /> {active ? 'Deactivate' : 'Activate'}
            </button>
            <Link href={`/logistics/carriers/edit/${id}`} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50">
              <Edit2 className="h-4 w-4" /> Edit
            </Link>
            {confirmDelete ? (
              <>
                <button onClick={remove} disabled={busy} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">Confirm delete</button>
                <button onClick={() => setConfirmDelete(false)} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
              </>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50">
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            )}
          </div>
        )}
      </div>
      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}

      <div className="flex gap-4 border-b border-gray-200">
        {(['overview', 'shipments', 'performance', 'activity'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`border-b-2 px-1 py-2 text-sm font-medium capitalize ${tab === t ? 'border-orange-600 text-orange-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t}{t === 'shipments' && data ? ` (${shipments.length})` : ''}
          </button>
        ))}
      </div>

      <LiveTabShell
        title={tab === 'overview' ? 'Carrier details' : tab === 'shipments' ? 'Shipments carried' : tab === 'performance' ? 'Performance' : 'Activity'}
        description={tab === 'performance' ? 'Computed from this carrier\'s shipments: on-time = delivered on or before the planned day.' : ''}
        href={tab === 'shipments' ? '/logistics/shipping' : '/logistics/carriers/performance'}
        hrefLabel={tab === 'shipments' ? 'Open shipping' : 'Compare carriers'}
        loading={loading}
        error={error}
        empty={!c || (tab === 'shipments' && shipments.length === 0)}
        emptyText={!c ? 'Carrier not found.' : 'This carrier has no shipments yet.'}
        onRetry={retry}
      >
        {c && tab === 'overview' && (
          <div className="space-y-4">
            <Section title="Contact">
              <Field label="Contact person" value={c.contactPersonName} />
              <Field label="Designation" value={c.contactPersonDesignation} />
              <Field label="Contact email" value={c.contactPersonEmail ?? c.email} />
              <Field label="Phone" value={c.contactPersonPhone ?? c.phone} />
              <Field label="Company email" value={c.email} />
              <Field label="Website" value={c.website} />
              <Field label="Address" value={[c.address, c.city, c.state, c.postalCode, c.country].filter(Boolean).join(', ')} />
            </Section>
            <Section title="Services">
              <Field label="Service types" value={c.serviceTypes} />
              <Field label="Service areas" value={c.serviceAreas} />
              <Field label="Specialisations" value={c.specializations} />
              <Field label="Vehicles / drivers" value={`${str(c.numberOfVehicles)} / ${str(c.numberOfDrivers)}`} />
              <Field label="GPS tracking" value={yes(c.hasGpsTracking)} />
              <Field label="International" value={yes(c.providesInternationalService)} />
            </Section>
            <Section title="Commercial">
              <Field label="Base rate" value={c.baseRate} />
              <Field label="Per km / per kg" value={`${str(c.perKmRate)} / ${str(c.perKgRate)}`} />
              <Field label="Minimum charge" value={c.minimumCharges} />
              <Field label="Payment terms" value={c.paymentTerms} />
              <Field label="Credit days" value={c.creditDays} />
              <Field label="Contract" value={c.contractNumber ? `${c.contractNumber} (${str(c.contractStatus)}, until ${date(c.contractEndDate)})` : null} />
            </Section>
            <Section title="Compliance and bank">
              <Field label="GSTIN" value={c.gstNumber} />
              <Field label="PAN" value={c.panNumber} />
              <Field label="Registration no." value={c.registrationNumber} />
              <Field label="Insurance" value={c.hasInsurance ? `${str(c.insuranceCompany)} · ${str(c.insurancePolicyNumber)} · expires ${date(c.insuranceExpiryDate)}` : 'No'} />
              <Field label="Bank" value={c.bankName} />
              <Field label="Account / IFSC" value={c.accountNumber ? `${c.accountNumber} / ${str(c.ifscCode)}` : null} />
            </Section>
            {(c.notes || c.description || c.blacklistReason) ? (
              <Section title="Notes">
                <Field label="Description" value={c.description} />
                <Field label="Notes" value={c.notes} />
                {c.blacklistReason ? <Field label="Blacklist reason" value={c.blacklistReason} /> : null}
              </Section>
            ) : null}
          </div>
        )}

        {tab === 'shipments' && (
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Shipment</th>
                  <th className="px-3 py-2">Route</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Dispatched</th>
                  <th className="px-3 py-2">Planned / delivered</th>
                  <th className="px-3 py-2 text-right">Freight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shipments.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <Link href={`/logistics/shipping/view/${s.id}`} className="font-medium text-blue-600 hover:underline">{s.shipmentNumber}</Link>
                      {s.trackingNumber ? <div className="text-xs text-gray-500">{s.trackingNumber}</div> : null}
                    </td>
                    <td className="px-3 py-2">{str(s.originCity ?? s.originName)} → {str(s.destinationCity ?? s.destinationName)}</td>
                    <td className="px-3 py-2">{s.status}</td>
                    <td className="px-3 py-2">{date(s.dispatchedDate)}</td>
                    <td className="px-3 py-2">{date(s.plannedDeliveryDate)} / {date(s.actualDeliveryDate)}</td>
                    <td className="px-3 py-2 text-right">{s.freightCharges != null ? money(Number(s.freightCharges)) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'performance' && perf && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="On-time" value={perf.onTimeRate == null ? '—' : `${perf.onTimeRate}%`} tone="text-green-600" />
              <StatCard label="Delivered (measured)" value={`${perf.delivered} (${perf.measured})`} />
              <StatCard label="Late" value={perf.late} tone={perf.late ? 'text-red-600' : 'text-gray-900'} />
              <StatCard label="Failed / returned" value={perf.failed} />
              <StatCard label="In transit" value={perf.active} tone="text-blue-600" />
              <StatCard label="Avg transit" value={perf.avgTransitDays == null ? '—' : `${perf.avgTransitDays} days`} />
              <StatCard label="Freight cost" value={money(perf.freightCost)} tone="text-orange-600" />
              <StatCard label="Rating" value={perf.performanceRating != null ? <span className="inline-flex items-center gap-1">{Number(perf.performanceRating).toFixed(1)} <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" /></span> : '—'} />
            </div>
            {c && (c.expectedOnTimeRate != null || c.guaranteedDeliveryDays != null) && (
              <div className="rounded-lg bg-white p-4 text-sm shadow-sm">
                <h3 className="mb-2 font-semibold text-gray-900">Against the SLA</h3>
                <p>Expected on-time: {str(c.expectedOnTimeRate)}% · actual: {perf.onTimeRate == null ? 'not measured yet' : `${perf.onTimeRate}%`}</p>
                <p>Guaranteed delivery: {str(c.guaranteedDeliveryDays)} days · average transit: {perf.avgTransitDays == null ? 'not measured yet' : `${perf.avgTransitDays} days`}</p>
              </div>
            )}
          </div>
        )}

        {tab === 'activity' && (
          <ul className="divide-y divide-gray-100 rounded-lg bg-white shadow-sm">
            {carrierActivity(c, shipments).map((e, i) => (
              <li key={i} className="flex justify-between gap-3 px-4 py-2 text-sm">
                <span className="text-gray-900">{e.text}</span>
                <span className="whitespace-nowrap text-gray-500">{dateTimeText(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </LiveTabShell>
    </div>
  );
}
