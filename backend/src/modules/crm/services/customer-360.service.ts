import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ServiceRequestRecord } from '../../after-sales-service/entities/service-request-record.entity';
import { Invoice, InvoiceStatus, InvoiceType } from '../../finance/entities/invoice.entity';
import { PrismaService } from '../../prisma/prisma.service';
import { slaState } from '../../after-sales-service/service-requests/sla';
import { CrmCustomer } from '../entities/crm-customer.entity';
import { InformationRequest } from '../entities/information-request.entity';
import { ActivityRecord } from '../entities/activity-record.entity';

/** How many rows of each list the 360 view returns (newest first). */
const LIST_LIMIT = 50;

const OPEN_OPPORTUNITY_STAGES_EXCLUDED = ['closed_won', 'closed_lost', 'won', 'lost'];
const CLOSED_TICKET = ['resolved', 'closed', 'cancelled'];
const OPEN_INVOICE = [
  InvoiceStatus.SUBMITTED,
  InvoiceStatus.APPROVED,
  InvoiceStatus.SENT,
  InvoiceStatus.PARTIALLY_PAID,
  InvoiceStatus.OVERDUE,
];
const CANCELLED_ORDER = ['cancelled', 'Cancelled', 'rejected', 'Rejected'];

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const iso = (v: unknown): string | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return isNaN(d.getTime()) ? null : d.toISOString();
};

export type TimelineKind =
  | 'interaction'
  | 'activity'
  | 'opportunity'
  | 'quotation'
  | 'order'
  | 'invoice'
  | 'service_request'
  | 'ticket'
  | 'information_request';

export interface TimelineEntry {
  kind: TimelineKind;
  id: string;
  type: string;
  title: string;
  detail?: string | null;
  status?: string | null;
  amount?: number | null;
  date: string;
  by?: string | null;
}

/**
 * One customer seen from every module: the CRM profile and contacts, the
 * pipeline, quotations, sales orders and posted invoices (read-only from the
 * sales and finance tables), after-sales service requests, support and CRM
 * tickets, information requests and the interaction history, plus the
 * figures derived from them (lifetime value, outstanding balance, health).
 *
 * Every read is company-scoped by the tenant filter (TypeORM) and the Prisma
 * tenant scope, so a customer id from another company is simply not found.
 */
@Injectable()
export class Customer360Service {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    @InjectRepository(InformationRequest)
    private readonly infoRequests: Repository<InformationRequest>,
    @InjectRepository(ServiceRequestRecord)
    private readonly serviceRequests: Repository<ServiceRequestRecord>,
    @InjectRepository(ActivityRecord)
    private readonly activityRecords: Repository<ActivityRecord>,
  ) {}

  async build(customerId: string) {
    const customer = await this.customers.findOne({ where: { id: customerId } });
    if (!customer) throw new NotFoundException(`Customer ${customerId} not found`);
    const profile = await this.prisma.customer
      .findFirst({ where: { id: customerId } })
      .catch(() => null);
    const name = customer.customerName;
    const byCustomer = { customerId };

    const [
      contacts,
      opportunities,
      crmQuotes,
      salesQuotations,
      orders,
      invoices,
      supportTickets,
      crmTickets,
      interactions,
      activities,
      infoRequests,
      serviceRequests,
    ] = await Promise.all([
      this.prisma.crmContact.findMany({
        where: { ...byCustomer, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.crmOpportunity.findMany({
        where: { ...byCustomer, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.crmQuote.findMany({
        where: { ...byCustomer, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.salesQuotation.findMany({
        where: byCustomer,
        orderBy: { quotationDate: 'desc' },
      }),
      this.prisma.salesOrder.findMany({ where: byCustomer, orderBy: { orderDate: 'desc' } }),
      this.invoices.find({
        where: { partyId: customerId, invoiceType: InvoiceType.SALES_INVOICE },
        order: { invoiceDate: 'DESC' },
      }),
      this.prisma.supportTicket.findMany({ where: byCustomer, orderBy: { createdAt: 'desc' } }),
      this.prisma.crmSupportTicket.findMany({
        where: { ...byCustomer, isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.crmInteraction.findMany({
        where: { ...byCustomer, isActive: true },
        orderBy: { dateTime: 'desc' },
      }),
      this.activityRecords.find({
        where: [{ customerId }, { relatedType: 'customer', relatedId: customerId }],
        order: { createdAt: 'DESC' },
      }),
      this.infoRequests.find({ where: { customerId }, order: { createdAt: 'DESC' } }),
      this.serviceRequests.find({
        where: { customerId, isActive: true },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const now = Date.now();
    const yearAgo = now - 365 * 86_400_000;
    const liveOrders = orders.filter((o) => !CANCELLED_ORDER.includes(o.status));
    const lifetimeValue = liveOrders.reduce((s, o) => s + num(o.totalAmount), 0);
    const last12mRevenue = liveOrders
      .filter((o) => new Date(o.orderDate).getTime() >= yearAgo)
      .reduce((s, o) => s + num(o.totalAmount), 0);
    const openInvoices = invoices.filter((i) => OPEN_INVOICE.includes(i.status));
    const outstanding = openInvoices.reduce((s, i) => s + num(i.balanceAmount), 0);
    const overdueInvoices = openInvoices.filter(
      (i) =>
        i.status === InvoiceStatus.OVERDUE || (i.dueDate && new Date(i.dueDate).getTime() < now),
    );
    const overdueAmount = overdueInvoices.reduce((s, i) => s + num(i.balanceAmount), 0);
    const openOpps = opportunities.filter(
      (o) => !OPEN_OPPORTUNITY_STAGES_EXCLUDED.includes(String(o.stage).toLowerCase()),
    );
    const wonOpps = opportunities.filter((o) =>
      ['closed_won', 'won'].includes(String(o.stage).toLowerCase()),
    );
    const lostOpps = opportunities.filter((o) =>
      ['closed_lost', 'lost'].includes(String(o.stage).toLowerCase()),
    );
    const openTickets =
      supportTickets.filter((t) => !CLOSED_TICKET.includes(t.status)).length +
      crmTickets.filter((t) => !CLOSED_TICKET.includes(t.status)).length;
    const openServiceRequests = serviceRequests.filter(
      (r) => !['resolved', 'closed', 'cancelled'].includes(String(r.status)),
    ).length;
    const openInfoRequests = infoRequests.filter(
      (r) => !['closed', 'cancelled'].includes(r.status),
    ).length;

    const touchDates = [
      ...interactions.map((i) => i.dateTime),
      ...activities.map((a) => a.completedAt ?? a.scheduledAt ?? a.createdAt),
    ]
      .map((d) => (d ? new Date(d).getTime() : 0))
      .filter((t) => t > 0 && t <= now);
    const lastContactAt = touchDates.length
      ? new Date(Math.max(...touchDates)).toISOString()
      : null;
    const csat = [
      ...supportTickets.map((t) => t.csatScore).filter((s): s is number => s != null),
      ...crmTickets.map((t) => t.customerSatisfaction).filter((s): s is number => s != null),
    ];
    const avgCsat = csat.length
      ? Math.round((csat.reduce((s, v) => s + v, 0) / csat.length) * 10) / 10
      : null;

    const health = this.health({
      overdueAmount,
      outstanding,
      openTickets,
      openServiceRequests,
      lastContactAt,
      last12mRevenue,
      avgCsat,
      now,
    });

    const timeline: TimelineEntry[] = [
      ...interactions.map((i) => ({
        kind: 'interaction' as const,
        id: i.id,
        type: i.type,
        title: i.subject,
        detail: i.description ?? i.outcome,
        status: i.outcome,
        date: iso(i.dateTime)!,
        by: i.performedByName,
      })),
      ...activities.map((a) => ({
        kind: 'activity' as const,
        id: a.id,
        type: a.type,
        title: a.subject,
        detail: a.description ?? a.outcome,
        status: a.status,
        date: iso(a.completedAt ?? a.scheduledAt ?? a.createdAt)!,
        by: a.assignedTo,
      })),
      ...opportunities.map((o) => ({
        kind: 'opportunity' as const,
        id: o.id,
        type: 'opportunity',
        title: o.name,
        status: o.stage,
        amount: num(o.amount),
        date: iso(o.createdAt)!,
        by: o.ownerName,
      })),
      ...salesQuotations.map((q) => ({
        kind: 'quotation' as const,
        id: q.id,
        type: 'quotation',
        title: `Quotation ${q.quotationNumber}`,
        status: q.status,
        amount: num(q.totalAmount),
        date: iso(q.quotationDate)!,
      })),
      ...crmQuotes.map((q) => ({
        kind: 'quotation' as const,
        id: q.id,
        type: 'crm_quote',
        title: `Quote ${q.quoteNumber}: ${q.title}`,
        status: q.status,
        amount: num(q.totalAmount),
        date: iso(q.createdAt)!,
        by: q.preparedByName,
      })),
      ...orders.map((o) => ({
        kind: 'order' as const,
        id: o.id,
        type: 'order',
        title: `Sales order ${o.orderNumber}`,
        status: o.status,
        amount: num(o.totalAmount),
        date: iso(o.orderDate)!,
        by: o.salesPersonName,
      })),
      ...invoices.map((i) => ({
        kind: 'invoice' as const,
        id: i.id,
        type: 'invoice',
        title: `Invoice ${i.invoiceNumber}`,
        status: i.status,
        amount: num(i.totalAmount),
        date: iso(i.invoiceDate)!,
      })),
      ...serviceRequests.map((r) => ({
        kind: 'service_request' as const,
        id: r.id,
        type: r.requestType,
        title: `Service request ${r.requestNumber}: ${r.problemReported ?? r.issueDescription}`,
        status: String(r.status),
        date: iso(r.createdAt)!,
      })),
      ...supportTickets.map((t) => ({
        kind: 'ticket' as const,
        id: t.id,
        type: 'support',
        title: `Ticket ${t.ticketNumber}: ${t.subject}`,
        status: t.status,
        date: iso(t.createdAt)!,
      })),
      ...crmTickets.map((t) => ({
        kind: 'ticket' as const,
        id: t.id,
        type: 'crm_ticket',
        title: `Ticket ${t.ticketNumber}: ${t.subject}`,
        status: t.status,
        date: iso(t.createdAt)!,
        by: t.assignedToName,
      })),
      ...infoRequests.map((r) => ({
        kind: 'information_request' as const,
        id: r.id,
        type: r.requestType,
        title: `Information request ${r.requestNumber}: ${r.subject}`,
        status: r.status,
        date: iso(r.createdAt)!,
        by: r.createdBy,
      })),
    ]
      .filter((e) => e.date)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 200);

    return {
      customer: {
        id: customer.id,
        customerCode: profile?.customerCode ?? null,
        name,
        customerType: profile?.customerType ?? null,
        industry: customer.industry,
        segment: customer.segment,
        status: customer.status,
        accountStatus: customer.accountStatus,
        lifecycleStage: customer.customerLifecycleStage,
        classification: customer.customerClassification,
        contactPerson: customer.contactPerson,
        email: customer.email,
        phone: customer.phone,
        website: profile?.website ?? customer.details?.website ?? null,
        location: customer.location,
        region: customer.region,
        address: profile?.address ?? null,
        accountManager: customer.accountManager,
        creditLimit: num(customer.creditLimit),
        creditStatus: customer.creditStatus,
        paymentTerms: customer.paymentTerms,
        parentCustomerId: customer.parentCustomerId,
        details: customer.details ?? null,
        blocks: {
          sales: !!customer.salesBlock,
          delivery: !!customer.deliveryBlock,
          billing: !!customer.billingBlock,
        },
        createdAt: iso(customer.createdAt),
      },
      metrics: {
        lifetimeValue,
        last12mRevenue,
        ordersCount: liveOrders.length,
        lastOrderDate: iso(liveOrders[0]?.orderDate),
        averageOrderValue: liveOrders.length ? Math.round(lifetimeValue / liveOrders.length) : 0,
        outstandingBalance: outstanding,
        overdueAmount,
        overdueInvoices: overdueInvoices.length,
        creditAvailable:
          num(customer.creditLimit) > 0 ? num(customer.creditLimit) - outstanding : null,
        openOpportunities: openOpps.length,
        pipelineValue: openOpps.reduce((s, o) => s + num(o.amount), 0),
        weightedPipeline: Math.round(
          openOpps.reduce((s, o) => s + (num(o.amount) * num(o.probability)) / 100, 0),
        ),
        winRate:
          wonOpps.length + lostOpps.length
            ? Math.round((wonOpps.length / (wonOpps.length + lostOpps.length)) * 100)
            : null,
        openTickets,
        openServiceRequests,
        openInformationRequests: openInfoRequests,
        averageCsat: avgCsat,
        lastContactAt,
        healthScore: health.score,
        healthBand: health.band,
        healthFactors: health.factors,
      },
      contacts: contacts.map((c) => ({
        id: c.id,
        name: `${c.firstName} ${c.lastName}`.trim(),
        position: c.position,
        department: c.department,
        email: c.email,
        phone: c.phone ?? c.mobile,
        contactType: c.contactType,
        isPrimary: c.contactType === 'primary',
        status: c.status,
        lastContactDate: iso(c.lastContactDate),
      })),
      opportunities: opportunities.slice(0, LIST_LIMIT).map((o) => ({
        id: o.id,
        number: o.opportunityNumber,
        name: o.name,
        stage: o.stage,
        probability: o.probability,
        amount: num(o.amount),
        expectedCloseDate: iso(o.expectedCloseDate),
        owner: o.ownerName,
      })),
      quotations: [
        ...salesQuotations.map((q) => ({
          id: q.id,
          source: 'sales' as const,
          number: q.quotationNumber,
          status: q.status,
          amount: num(q.totalAmount),
          date: iso(q.quotationDate),
          validUntil: iso(q.validUntil),
        })),
        ...crmQuotes.map((q) => ({
          id: q.id,
          source: 'crm' as const,
          number: q.quoteNumber,
          status: q.status,
          amount: num(q.totalAmount),
          date: iso(q.createdAt),
          validUntil: iso(q.validUntil),
        })),
      ]
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .slice(0, LIST_LIMIT),
      orders: orders.slice(0, LIST_LIMIT).map((o) => ({
        id: o.id,
        number: o.orderNumber,
        date: iso(o.orderDate),
        status: o.status,
        paymentStatus: o.paymentStatus,
        amount: num(o.totalAmount),
        balance: num(o.balanceAmount),
        promisedDeliveryDate: iso(o.promisedDeliveryDate),
      })),
      invoices: invoices.slice(0, LIST_LIMIT).map((i) => ({
        id: i.id,
        number: i.invoiceNumber,
        date: iso(i.invoiceDate),
        dueDate: iso(i.dueDate),
        status: i.status,
        amount: num(i.totalAmount),
        balance: num(i.balanceAmount),
        overdue: overdueInvoices.includes(i),
      })),
      serviceRequests: serviceRequests.slice(0, LIST_LIMIT).map((r) => ({
        id: r.id,
        number: r.requestNumber,
        subject: r.problemReported ?? r.issueDescription,
        status: r.status,
        priority: r.priority,
        slaStatus: slaState(r),
        createdAt: iso(r.createdAt),
      })),
      tickets: [
        ...supportTickets.map((t) => ({
          id: t.id,
          source: 'support' as const,
          number: t.ticketNumber,
          subject: t.subject,
          status: t.status,
          priority: t.priority,
          assignee: t.assignedAgentId ?? t.assignedTeam ?? null,
          createdAt: iso(t.createdAt),
        })),
        ...crmTickets.map((t) => ({
          id: t.id,
          source: 'crm' as const,
          number: t.ticketNumber,
          subject: t.subject,
          status: t.status,
          priority: t.priority,
          assignee: t.assignedToName ?? null,
          createdAt: iso(t.createdAt),
        })),
      ]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, LIST_LIMIT),
      informationRequests: infoRequests.slice(0, LIST_LIMIT).map((r) => ({
        id: r.id,
        number: r.requestNumber,
        subject: r.subject,
        status: r.status,
        priority: r.priority,
        dueDate: iso(r.dueDate),
        createdAt: iso(r.createdAt),
      })),
      timeline,
    };
  }

  /**
   * 0-100 account health: starts at 100 and loses points for money overdue,
   * unresolved service issues, poor satisfaction and going quiet, and keeps
   * them for recent business. The factors explain the score on screen.
   */
  private health(p: {
    overdueAmount: number;
    outstanding: number;
    openTickets: number;
    openServiceRequests: number;
    lastContactAt: string | null;
    last12mRevenue: number;
    avgCsat: number | null;
    now: number;
  }): { score: number; band: 'healthy' | 'watch' | 'at_risk'; factors: string[] } {
    let score = 100;
    const factors: string[] = [];
    if (p.overdueAmount > 0) {
      const share = p.outstanding > 0 ? p.overdueAmount / p.outstanding : 1;
      const hit = Math.round(10 + 20 * Math.min(1, share));
      score -= hit;
      factors.push(`Overdue invoices (-${hit})`);
    }
    const issues = p.openTickets + p.openServiceRequests;
    if (issues > 0) {
      const hit = Math.min(20, issues * 5);
      score -= hit;
      factors.push(`${issues} open ticket(s) or service request(s) (-${hit})`);
    }
    if (p.avgCsat != null && p.avgCsat < 3.5) {
      const hit = p.avgCsat < 2.5 ? 15 : 8;
      score -= hit;
      factors.push(`Low satisfaction ${p.avgCsat}/5 (-${hit})`);
    }
    const quietDays = p.lastContactAt
      ? (p.now - new Date(p.lastContactAt).getTime()) / 86_400_000
      : null;
    if (quietDays == null || quietDays > 90) {
      score -= 15;
      factors.push(
        quietDays == null ? 'No recorded contact (-15)' : 'No contact in 90+ days (-15)',
      );
    } else if (quietDays > 30) {
      score -= 5;
      factors.push('No contact in 30+ days (-5)');
    }
    if (p.last12mRevenue <= 0) {
      score -= 10;
      factors.push('No orders in the last 12 months (-10)');
    }
    score = Math.max(0, Math.min(100, score));
    return { score, band: score >= 75 ? 'healthy' : score >= 50 ? 'watch' : 'at_risk', factors };
  }
}
