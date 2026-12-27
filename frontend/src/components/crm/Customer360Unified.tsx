'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  FileQuestion,
  FileText,
  HeadphonesIcon,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Target,
  User,
  Wrench,
} from 'lucide-react';
import { Customer360, customer360Service, TimelineKind } from '@/services/customer-360.service';
import { InformationRequestDialog } from '@/components/crm/information-requests/InformationRequestDialog';
import { LogInteractionDialog } from '@/components/crm/LogInteractionDialog';
import { companyCurrency } from '@/lib/currency';

const money = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), maximumFractionDigits: 0 }).format(v || 0);
const day = (v: string | null | undefined) => (v ? dateText(v, 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '-');

const KIND_META: Record<TimelineKind, { label: string; icon: React.ElementType; tone: string }> = {
  interaction: { label: 'Interactions', icon: MessageSquare, tone: 'bg-blue-100 text-blue-700' },
  activity: { label: 'Activities', icon: Activity, tone: 'bg-gray-100 text-gray-700' },
  opportunity: { label: 'Opportunities', icon: Target, tone: 'bg-orange-100 text-orange-700' },
  quotation: { label: 'Quotations', icon: FileText, tone: 'bg-purple-100 text-purple-700' },
  order: { label: 'Orders', icon: ShoppingCart, tone: 'bg-cyan-100 text-cyan-700' },
  invoice: { label: 'Invoices', icon: Receipt, tone: 'bg-emerald-100 text-emerald-700' },
  service_request: { label: 'Service requests', icon: Wrench, tone: 'bg-amber-100 text-amber-700' },
  ticket: { label: 'Tickets', icon: HeadphonesIcon, tone: 'bg-red-100 text-red-700' },
  information_request: { label: 'Information requests', icon: FileQuestion, tone: 'bg-indigo-100 text-indigo-700' },
};

/** Where each record of the 360 view opens. */
export function recordHref(kind: TimelineKind, id: string, type?: string): string | null {
  switch (kind) {
    case 'opportunity':
      return `/crm/opportunities/${id}`;
    case 'quotation':
      return type === 'crm_quote' || type === 'crm' ? `/crm/quotes/view/${id}` : `/sales/quotations/${id}`;
    case 'order':
      return `/sales/orders/${id}`;
    case 'invoice':
      return `/sales/invoices/${id}`;
    case 'service_request':
      return `/after-sales-service/service-requests/view/${id}`;
    case 'ticket':
      return type === 'crm_ticket' || type === 'crm' ? '/crm/support/tickets' : `/support/tickets/view/${id}`;
    case 'information_request':
      return `/crm/information-requests?id=${id}`;
    default:
      return null;
  }
}

type Tab = 'timeline' | 'opportunities' | 'quotations' | 'orders' | 'invoices' | 'service' | 'requests';

function Kpi({ title, value, sub, tone }: { title: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3">
      <p className="text-xs text-gray-500">{title}</p>
      <p className={`text-base font-semibold ${tone ?? 'text-gray-900'}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-gray-500 py-3 text-center">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <DataGrid emptyText={null}>
        <thead>
          <tr className="text-gray-500">
            {head.map((h) => (
              <th key={h} className="pr-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="last:border-0">
              {r.map((c, j) => (
                <td key={j} className="pr-3 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </div>
  );
}

const linkCls = 'text-blue-600 hover:underline';

/** Company data from the customer form, shown when filled in. */
const COMPANY_DETAILS: Array<[key: string, title: string]> = [
  ['legalName', 'Legal name'],
  ['tradeName', 'Trade name'],
  ['gstNumber', 'GST'],
  ['panNumber', 'PAN'],
  ['tanNumber', 'TAN'],
  ['udyamNumber', 'Udyam'],
  ['companySize', 'Company size'],
  ['annualRevenue', 'Annual revenue'],
  ['website', 'Website'],
  ['salesRepresentative', 'Sales representative'],
  ['incoterms', 'Incoterms'],
  ['paymentMethod', 'Payment method'],
  ['specialInstructions', 'Instructions'],
];

/**
 * Customer360Unified: the unified customer view. Loads everything for one
 * customer from GET /crm/customers/:id/360 (CRM, sales, finance, after-sales,
 * support) and lets the user log an interaction or raise an information
 * request on the spot.
 */
export function Customer360Unified({ customerId }: { customerId: string }) {
  const [data, setData] = useState<Customer360 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('timeline');
  const [kind, setKind] = useState<TimelineKind | 'all'>('all');
  const [dialog, setDialog] = useState<'interaction' | 'request' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await customer360Service.get(customerId));
    } catch (e: any) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    load();
  }, [load]);

  const timeline = useMemo(
    () => (data ? (data.timeline ?? []).filter((t) => kind === 'all' || t.kind === kind) : []),
    [data, kind],
  );

  if (loading && !data) return <p className="text-sm text-gray-500 p-3">Loading customer…</p>;
  if (error || !data)
    return (
      <div className="p-3 text-sm text-red-600">
        {error ?? 'Customer not found'}{' '}
        <button onClick={load} className="ml-2 text-blue-600 underline">
          Retry
        </button>
      </div>
    );

  const { customer: c, metrics: m } = data;
  const healthTone = m.healthBand === 'healthy' ? 'text-green-600' : m.healthBand === 'watch' ? 'text-amber-600' : 'text-red-600';
  const city = c.address?.city ?? c.location;

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'timeline', label: 'Timeline', count: (data.timeline ?? []).length },
    { id: 'opportunities', label: 'Opportunities', count: (data.opportunities ?? []).length },
    { id: 'quotations', label: 'Quotations', count: (data.quotations ?? []).length },
    { id: 'orders', label: 'Orders', count: (data.orders ?? []).length },
    { id: 'invoices', label: 'Invoices', count: (data.invoices ?? []).length },
    { id: 'service', label: 'Service & tickets', count: (data.serviceRequests ?? []).length + (data.tickets ?? []).length },
    { id: 'requests', label: 'Information requests', count: (data.informationRequests ?? []).length },
  ];

  return (
    <div className="space-y-2">
      {/* Profile */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{c.name}</h2>
            <p className="text-sm text-gray-600">
              {[c.customerCode, c.industry, c.segment, label(c.lifecycleStage)].filter((x) => x && x !== '-').join(' · ')}
            </p>
            <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-600">
              {c.email && (
                <a href={`mailto:${c.email}`} className="flex items-center gap-1 hover:text-blue-600">
                  <Mail className="h-3 w-3" /> {c.email}
                </a>
              )}
              {c.phone && (
                <a href={`tel:${c.phone}`} className="flex items-center gap-1 hover:text-blue-600">
                  <Phone className="h-3 w-3" /> {c.phone}
                </a>
              )}
              {city && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {city}
                </span>
              )}
              {c.accountManager && (
                <span className="flex items-center gap-1">
                  <User className="h-3 w-3" /> {c.accountManager}
                </span>
              )}
            </div>
            {(c.blocks.sales || c.blocks.delivery || c.blocks.billing) && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                Blocked for {[c.blocks.sales && 'sales', c.blocks.delivery && 'delivery', c.blocks.billing && 'billing'].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={load} title="Reload">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDialog('interaction')}>
            Log interaction
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDialog('request')}>
            New information request
          </Button>
          <Link href={`/crm/customers/edit/${c.id}`} className={buttonVariants({ size: 'sm' })}>
            Edit customer
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        <Kpi title="Lifetime value" value={money(m.lifetimeValue)} sub={`${m.ordersCount} orders · last ${day(m.lastOrderDate)}`} />
        <Kpi title="Last 12 months" value={money(m.last12mRevenue)} sub={`Avg order ${money(m.averageOrderValue)}`} />
        <Kpi
          title="Outstanding"
          value={money(m.outstandingBalance)}
          sub={m.overdueAmount > 0 ? `${money(m.overdueAmount)} overdue (${m.overdueInvoices})` : 'Nothing overdue'}
          tone={m.overdueAmount > 0 ? 'text-red-600' : undefined}
        />
        <Kpi
          title="Open pipeline"
          value={money(m.pipelineValue)}
          sub={`${m.openOpportunities} open · weighted ${money(m.weightedPipeline)}${m.winRate != null ? ` · win ${m.winRate}%` : ''}`}
        />
        <Kpi
          title="Service"
          value={`${m.openTickets + m.openServiceRequests} open`}
          sub={`${m.openTickets} tickets · ${m.openServiceRequests} service · ${m.openInformationRequests} info req.${m.averageCsat != null ? ` · CSAT ${m.averageCsat}` : ''}`}
        />
        <div className="bg-white rounded-lg border border-gray-200 p-3" title={(m.healthFactors ?? []).join('\n')}>
          <p className="text-xs text-gray-500">Account health</p>
          <p className={`text-base font-semibold ${healthTone}`}>
            {m.healthScore}/100 <span className="text-xs font-normal">{label(m.healthBand)}</span>
          </p>
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
            {(m.healthFactors ?? []).length ? (m.healthFactors ?? []).join('; ') : 'No risk signals'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
        {/* Contacts + account */}
        <div className="space-y-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Contacts ({(data.contacts ?? []).length})</h3>
              <Link href={`/crm/contacts/add?customerId=${c.id}`} className="text-xs text-blue-600 hover:underline">
                Add
              </Link>
            </div>
            {(data.contacts ?? []).length === 0 && <p className="text-xs text-gray-500">No contacts recorded.</p>}
            <ul className="space-y-2">
              {(data.contacts ?? []).map((p) => (
                <li key={p.id} className="text-sm">
                  <p className="font-medium text-gray-900">
                    {p.name} {p.isPrimary && <span className="text-xs px-1 rounded bg-blue-100 text-blue-700">primary</span>}
                  </p>
                  <p className="text-xs text-gray-500">{[p.position, p.department].filter(Boolean).join(', ')}</p>
                  <div className="flex gap-3 text-xs">
                    {p.email && (
                      <a className={linkCls} href={`mailto:${p.email}`}>
                        {p.email}
                      </a>
                    )}
                    {p.phone && (
                      <a className={linkCls} href={`tel:${p.phone}`}>
                        {p.phone}
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3 text-sm space-y-1">
            <h3 className="text-sm font-semibold text-gray-900 mb-1">Account</h3>
            {COMPANY_DETAILS.filter(([key]) => c.details?.[key]).map(([key, title]) => (
              <p key={key}>
                <span className="text-gray-500">{title}:</span> {String(c.details?.[key])}
              </p>
            ))}
            <p>
              <span className="text-gray-500">Status:</span> {label(c.status)} / {label(c.accountStatus)}
            </p>
            <p>
              <span className="text-gray-500">Credit limit:</span> {c.creditLimit ? money(c.creditLimit) : '-'}
              {m.creditAvailable != null && <span className="text-gray-500"> ({money(m.creditAvailable)} available)</span>}
            </p>
            <p>
              <span className="text-gray-500">Payment terms:</span> {c.paymentTerms ?? '-'}
            </p>
            <p>
              <span className="text-gray-500">Last contact:</span> {day(m.lastContactAt)}
            </p>
            <p>
              <span className="text-gray-500">Customer since:</span> {day(c.createdAt)}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="lg:col-span-3 bg-white rounded-lg border border-gray-200">
          <div className="flex flex-wrap gap-1 border-b px-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-2 text-sm border-b-2 -mb-px ${tab === t.id ? 'border-blue-600 text-blue-700 font-medium' : 'border-transparent text-gray-600'}`}
              >
                {t.label} <span className="text-xs text-gray-400">{t.count}</span>
              </button>
            ))}
          </div>
          <div className="p-3">
            {tab === 'timeline' && (
              <>
                <div className="flex flex-wrap gap-1 mb-2">
                  {(['all', ...Object.keys(KIND_META)] as Array<TimelineKind | 'all'>).map((k) => (
                    <button
                      key={k}
                      onClick={() => setKind(k)}
                      className={`px-1.5 py-0.5 text-xs rounded border ${kind === k ? 'bg-blue-600 text-white border-blue-600' : 'text-gray-600'}`}
                    >
                      {k === 'all' ? 'All' : KIND_META[k].label}
                    </button>
                  ))}
                </div>
                {timeline.length === 0 && <p className="text-sm text-gray-500 py-3 text-center">Nothing recorded yet.</p>}
                <ul className="space-y-2">
                  {timeline.map((t) => {
                    const meta = KIND_META[t.kind];
                    const Icon = meta.icon;
                    const href = recordHref(t.kind, t.id, t.type);
                    return (
                      <li key={`${t.kind}-${t.id}`} className="flex gap-3">
                        <span className="flex-shrink-0 text-gray-400">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap justify-between gap-2">
                            {href ? (
                              <Link href={href} className="text-sm font-medium text-gray-900 hover:text-blue-600">
                                {t.title}
                              </Link>
                            ) : (
                              <p className="text-sm font-medium text-gray-900">{t.title}</p>
                            )}
                            <span className="text-xs text-gray-500">{day(t.date)}</span>
                          </div>
                          <p className="text-xs text-gray-500">
                            {[label(t.type), t.status && label(t.status), t.amount ? money(t.amount) : null, t.by]
                              .filter((x) => x && x !== '-')
                              .join(' · ')}
                          </p>
                          {t.detail && <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{t.detail}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {tab === 'opportunities' && (
              <Table
                head={['Opportunity', 'Stage', 'Probability', 'Amount', 'Expected close', 'Owner']}
                empty="No opportunities."
                rows={(data.opportunities ?? []).map((o) => [
                  <Link key="l" className={linkCls} href={`/crm/opportunities/${o.id}`}>
                    {o.number} {o.name}
                  </Link>,
                  label(o.stage),
                  `${o.probability}%`,
                  money(o.amount),
                  day(o.expectedCloseDate),
                  o.owner ?? '-',
                ])}
              />
            )}

            {tab === 'quotations' && (
              <Table
                head={['Quotation', 'Source', 'Status', 'Amount', 'Date', 'Valid until']}
                empty="No quotations."
                rows={(data.quotations ?? []).map((q) => [
                  <Link key="l" className={linkCls} href={recordHref('quotation', q.id, q.source)!}>
                    {q.number}
                  </Link>,
                  q.source === 'sales' ? 'Sales' : 'CRM',
                  label(q.status),
                  money(q.amount),
                  day(q.date),
                  day(q.validUntil),
                ])}
              />
            )}

            {tab === 'orders' && (
              <Table
                head={['Order', 'Date', 'Status', 'Payment', 'Amount', 'Balance', 'Promised']}
                empty="No sales orders."
                rows={(data.orders ?? []).map((o) => [
                  <Link key="l" className={linkCls} href={`/sales/orders/${o.id}`}>
                    {o.number}
                  </Link>,
                  day(o.date),
                  label(o.status),
                  label(o.paymentStatus),
                  money(o.amount),
                  money(o.balance),
                  day(o.promisedDeliveryDate),
                ])}
              />
            )}

            {tab === 'invoices' && (
              <Table
                head={['Invoice', 'Date', 'Due', 'Status', 'Amount', 'Balance']}
                empty="No sales invoices."
                rows={(data.invoices ?? []).map((i) => [
                  <Link key="l" className={linkCls} href={`/sales/invoices/${i.id}`}>
                    {i.number}
                  </Link>,
                  day(i.date),
                  <span key="d" className={i.overdue ? 'text-red-600 font-medium' : ''}>
                    {day(i.dueDate)}
                    {i.overdue ? ' (overdue)' : ''}
                  </span>,
                  i.status,
                  money(i.amount),
                  money(i.balance),
                ])}
              />
            )}

            {tab === 'service' && (
              <div className="space-y-2">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="text-sm font-semibold">Service requests</h4>
                    <Link href={`/after-sales-service/service-requests/add?customerId=${c.id}`} className="text-xs text-blue-600 hover:underline">
                      New service request
                    </Link>
                  </div>
                  <Table
                    head={['Request', 'Subject', 'Priority', 'Status', 'SLA', 'Raised']}
                    empty="No service requests."
                    rows={(data.serviceRequests ?? []).map((r) => [
                      <Link key="l" className={linkCls} href={`/after-sales-service/service-requests/view/${r.id}`}>
                        {r.number}
                      </Link>,
                      r.subject,
                      label(r.priority),
                      label(r.status),
                      label(r.slaStatus),
                      day(r.createdAt),
                    ])}
                  />
                </div>
                <div>
                  <h4 className="text-sm font-semibold mb-1">Tickets</h4>
                  <Table
                    head={['Ticket', 'Subject', 'Priority', 'Status', 'Assignee', 'Opened']}
                    empty="No tickets."
                    rows={(data.tickets ?? []).map((t) => [
                      <Link key="l" className={linkCls} href={recordHref('ticket', t.id, t.source)!}>
                        {t.number}
                      </Link>,
                      t.subject,
                      label(t.priority),
                      label(t.status),
                      t.assignee ?? '-',
                      day(t.createdAt),
                    ])}
                  />
                </div>
              </div>
            )}

            {tab === 'requests' && (
              <Table
                head={['Request', 'Subject', 'Priority', 'Status', 'Due', 'Raised']}
                empty="No information requests."
                rows={(data.informationRequests ?? []).map((r) => [
                  <Link key="l" className={linkCls} href={`/crm/information-requests?id=${r.id}`}>
                    {r.number}
                  </Link>,
                  r.subject,
                  label(r.priority),
                  label(r.status),
                  day(r.dueDate),
                  day(r.createdAt),
                ])}
              />
            )}
          </div>
        </div>
      </div>

      {dialog === 'interaction' && (
        <LogInteractionDialog
          customerId={c.id}
          customerName={c.name}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            load();
          }}
        />
      )}
      {dialog === 'request' && (
        <InformationRequestDialog
          presetCustomer={{ id: c.id, name: c.name }}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </div>
  );
}

export default Customer360Unified;
