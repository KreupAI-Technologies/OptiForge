import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, IsNull, LessThanOrEqual, Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  ReportDefinition,
  ReportFormat,
  normalizeFormat,
  renderCsv,
  renderReport,
} from '../../../common/utils/report-render.util';
import { EmailService } from '../../notifications/services/email.service';
import { ReportSchedule, ReportFrequency } from '../entities/report-schedule.entity';
import { ServiceRequestRecord } from '../entities/service-request-record.entity';
import { ServiceInvoiceRecord } from '../entities/service-invoice-record.entity';
import { ServiceContractRecord } from '../entities/service-contract-record.entity';
import { ServiceFeedback } from '../entities/service-feedback.entity';
import { WarrantyClaimRecord } from '../entities/warranty-claim-record.entity';
import { InstallationRecord } from '../entities/installation-record.entity';
import {
  CreateReportScheduleDto,
  ReportTemplateKey,
  UpdateReportScheduleDto,
} from '../dto/report-schedule.dto';
import { ServiceAnalyticsService } from './service-analytics.service';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

const DAY = 24 * 60 * 60 * 1000;

export interface TemplateInfo {
  key: ReportTemplateKey;
  name: string;
  description: string;
  category: string;
  dataPoints: string[];
}

/** The report templates the after-sales reports centre offers. */
export const SERVICE_REPORT_TEMPLATES: TemplateInfo[] = [
  {
    key: 'sla',
    name: 'SLA Performance Analysis',
    description:
      'Response and resolution SLA compliance for every service request raised in the period',
    category: 'Operations',
    dataPoints: [
      'Response SLA %',
      'Resolution SLA %',
      'Avg response time',
      'Avg resolution time',
      'SLA breaches',
    ],
  },
  {
    key: 'revenue',
    name: 'Revenue & Financial Performance',
    description:
      'Service invoices raised in the period with totals by invoice type and payment status',
    category: 'Finance',
    dataPoints: ['Total invoiced', 'Revenue by type', 'Collected', 'Outstanding'],
  },
  {
    key: 'engineers',
    name: 'Engineer Performance Scorecard',
    description:
      'Jobs completed, first-time fixes, resolution time, ratings and SLA compliance per engineer',
    category: 'HR & Operations',
    dataPoints: [
      'Jobs completed',
      'First-time fix',
      'Avg resolution time',
      'Customer rating',
      'SLA compliance %',
    ],
  },
  {
    key: 'contracts',
    name: 'Contract Renewal Pipeline',
    description:
      'Service contracts ending in the period or the 90 days after it, with renewal status and value',
    category: 'Sales & CRM',
    dataPoints: ['Expiring contracts', 'Renewal status', 'Contract value', 'Auto-renewal'],
  },
  {
    key: 'satisfaction',
    name: 'Customer Satisfaction Report',
    description: 'NPS answers and service ratings received in the period',
    category: 'Quality',
    dataPoints: ['NPS score', 'CSAT score', 'Responses', 'Comments'],
  },
  {
    key: 'trends',
    name: 'Service Trends & Insights',
    description:
      'Service request volume by request type and issue category, with resolution figures',
    category: 'Operations',
    dataPoints: ['Request volume', 'Issue categories', 'Open vs resolved', 'Avg resolution time'],
  },
  {
    key: 'billing',
    name: 'Billing & Payment Summary',
    description: 'Unpaid service invoices as of the end of the period, with ageing buckets',
    category: 'Finance',
    dataPoints: ['Outstanding balance', 'Days overdue', 'Ageing buckets'],
  },
  {
    key: 'warranty',
    name: 'Warranty Claims Analysis',
    description: 'Warranty claims raised in the period with claim and approved values',
    category: 'Quality & Finance',
    dataPoints: ['Total claims', 'Approval rate', 'Claim value', 'Defect types'],
  },
  {
    key: 'installations',
    name: 'Installation Performance',
    description: 'Installations scheduled in the period: completion, on-time rate and ratings',
    category: 'Operations',
    dataPoints: ['Jobs completed', 'On-time rate', 'Avg installation time', 'Customer rating'],
  },
];

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const day = (d: Date | string | null | undefined) =>
  d ? new Date(d).toISOString().slice(0, 10) : '';
const hours = (a: Date | string | null | undefined, b: Date | string | null | undefined) =>
  a && b ? Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 3600000) * 10) / 10 : null;
const pct = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : '—';
const money = (v: number) => Math.round(v * 100) / 100;

/** Next run after `from` for a frequency; null for on-demand reports. */
export function nextRunAfter(frequency: ReportFrequency, from: Date): Date | null {
  const d = new Date(from);
  switch (frequency) {
    case 'daily':
      return new Date(d.getTime() + DAY);
    case 'weekly':
      return new Date(d.getTime() + 7 * DAY);
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      return d;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      return d;
    default:
      return null;
  }
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string,
  );
}

/**
 * After-sales reports: datasets built from the live records for each
 * template, rendered as PDF / Excel / CSV, plus saved reports that can be run
 * on demand or on a schedule and emailed to their recipients.
 */
@Injectable()
export class ServiceReportsService {
  private readonly logger = new Logger(ServiceReportsService.name);

  constructor(
    @InjectRepository(ReportSchedule) private readonly schedules: Repository<ReportSchedule>,
    @InjectRepository(ServiceRequestRecord)
    private readonly requests: Repository<ServiceRequestRecord>,
    @InjectRepository(ServiceInvoiceRecord)
    private readonly invoices: Repository<ServiceInvoiceRecord>,
    @InjectRepository(ServiceContractRecord)
    private readonly contracts: Repository<ServiceContractRecord>,
    @InjectRepository(ServiceFeedback) private readonly feedback: Repository<ServiceFeedback>,
    @InjectRepository(WarrantyClaimRecord) private readonly claims: Repository<WarrantyClaimRecord>,
    @InjectRepository(InstallationRecord)
    private readonly installations: Repository<InstallationRecord>,
    private readonly analytics: ServiceAnalyticsService,
    private readonly email: EmailService,
  ) {}

  templates() {
    return SERVICE_REPORT_TEMPLATES;
  }

  /** Parse a from/to pair (YYYY-MM-DD); defaults to the last 30 days. `to` covers the whole day. */
  period(from?: string, to?: string): { from: Date; to: Date } {
    const end = to ? new Date(to) : new Date();
    if (Number.isNaN(end.getTime())) throw new BadRequestException('Invalid "to" date');
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) end.setHours(23, 59, 59, 999);
    const start = from ? new Date(from) : new Date(end.getTime() - 30 * DAY);
    if (Number.isNaN(start.getTime())) throw new BadRequestException('Invalid "from" date');
    if (start > end) throw new BadRequestException('"from" must be before "to"');
    return { from: start, to: end };
  }

  private info(template: string): TemplateInfo {
    const t = SERVICE_REPORT_TEMPLATES.find((x) => x.key === template);
    if (!t) throw new BadRequestException(`Unknown report template "${template}"`);
    return t;
  }

  /** Build the dataset for a template over [from, to]. */
  async build(template: string, from: Date, to: Date): Promise<ReportDefinition> {
    const t = this.info(template);
    const base = { title: t.name, subtitle: `${day(from)} to ${day(to)}`, generatedAt: new Date() };
    const range = Between(from, to);

    switch (t.key) {
      case 'sla': {
        const rows = await this.requests.find({
          where: { requestDate: range, isActive: true },
          order: { requestDate: 'ASC' },
        });
        const resolved = rows.filter((r) => r.status === 'resolved' || r.status === 'closed');
        return {
          ...base,
          columns: [
            { key: 'number', header: 'Request' },
            { key: 'date', header: 'Raised' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'priority', header: 'Priority' },
            { key: 'status', header: 'Status' },
            { key: 'responseHours', header: 'Response (h)', numeric: true },
            { key: 'resolutionHours', header: 'Resolution (h)', numeric: true },
            { key: 'responseBreached', header: 'Response breached' },
            { key: 'resolutionBreached', header: 'Resolution breached' },
          ],
          rows: rows.map((r) => ({
            number: r.requestNumber,
            date: day(r.requestDate),
            customer: r.customerName,
            priority: r.priority,
            status: r.status,
            responseHours: hours(r.requestDate, r.acknowledgedAt),
            resolutionHours: hours(r.requestDate, r.completedAt ?? r.closedAt),
            responseBreached: r.responseBreached ? 'Yes' : 'No',
            resolutionBreached: r.slaBreached ? 'Yes' : 'No',
          })),
          summary: {
            'Requests raised': rows.length,
            'Response SLA met': pct(rows.filter((r) => !r.responseBreached).length, rows.length),
            'Resolved / closed': resolved.length,
            'Resolution SLA met': pct(
              resolved.filter((r) => !r.slaBreached).length,
              resolved.length,
            ),
          },
        };
      }

      case 'revenue': {
        const rows = await this.invoices.find({
          where: { invoiceDate: range, isActive: true, status: Not('cancelled') },
          order: { invoiceDate: 'ASC' },
        });
        const byType = new Map<string, number>();
        rows.forEach((r) =>
          byType.set(r.invoiceType, (byType.get(r.invoiceType) ?? 0) + n(r.grandTotal)),
        );
        const total = rows.reduce((s, r) => s + n(r.grandTotal), 0);
        const paid = rows.reduce((s, r) => s + n(r.amountPaid), 0);
        return {
          ...base,
          columns: [
            { key: 'number', header: 'Invoice' },
            { key: 'date', header: 'Date' },
            { key: 'type', header: 'Type' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'total', header: 'Grand total', numeric: true },
            { key: 'paid', header: 'Paid', numeric: true },
            { key: 'balance', header: 'Balance', numeric: true },
            { key: 'paymentStatus', header: 'Payment' },
          ],
          rows: rows.map((r) => ({
            number: r.invoiceNumber,
            date: day(r.invoiceDate),
            type: r.invoiceType,
            customer: r.customerName,
            total: money(n(r.grandTotal)),
            paid: money(n(r.amountPaid)),
            balance: money(n(r.balanceDue)),
            paymentStatus: r.paymentStatus,
          })),
          summary: {
            Invoices: rows.length,
            'Total invoiced': money(total),
            Collected: money(paid),
            Outstanding: money(total - paid),
            ...Object.fromEntries(
              [...byType.entries()].map(([k, v]) => [`Revenue: ${k}`, money(v)]),
            ),
          },
        };
      }

      case 'engineers': {
        const rows = await this.analytics.getTechnicians(from, to);
        return {
          ...base,
          columns: [
            { key: 'code', header: 'Code' },
            { key: 'name', header: 'Engineer', width: 2 },
            { key: 'region', header: 'Region' },
            { key: 'totalServices', header: 'Jobs completed', numeric: true },
            { key: 'ftfCount', header: 'First-time fixes', numeric: true },
            { key: 'avgResolutionTime', header: 'Avg resolution (min)', numeric: true },
            { key: 'rating', header: 'Rating', numeric: true },
            { key: 'slaCompliance', header: 'SLA compliance %', numeric: true },
          ],
          rows: rows.map((r) => ({ ...r })),
          summary: {
            Engineers: rows.length,
            'Jobs completed': rows.reduce((s, r) => s + r.totalServices, 0),
            'First-time fixes': rows.reduce((s, r) => s + r.ftfCount, 0),
          },
        };
      }

      case 'contracts': {
        const until = new Date(to.getTime() + 90 * DAY);
        const rows = await this.contracts.find({
          where: { endDate: Between(from, until), isActive: true },
          order: { endDate: 'ASC' },
        });
        const renewal = (c: ServiceContractRecord) =>
          c.renewedToId || c.status === 'renewed'
            ? 'Renewed'
            : new Date(c.endDate) < new Date()
              ? 'Not renewed'
              : 'Expiring';
        return {
          ...base,
          subtitle: `Ending ${day(from)} to ${day(until)}`,
          columns: [
            { key: 'number', header: 'Contract' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'type', header: 'Type' },
            { key: 'start', header: 'Start' },
            { key: 'end', header: 'End' },
            { key: 'status', header: 'Status' },
            { key: 'renewal', header: 'Renewal' },
            { key: 'autoRenewal', header: 'Auto-renew' },
            { key: 'value', header: 'Value', numeric: true },
          ],
          rows: rows.map((c) => ({
            number: c.contractNumber,
            customer: c.customerName,
            type: c.contractType,
            start: day(c.startDate),
            end: day(c.endDate),
            status: c.status,
            renewal: renewal(c),
            autoRenewal: c.autoRenewal ? 'Yes' : 'No',
            value: money(n(c.totalAmount)),
          })),
          summary: {
            Contracts: rows.length,
            Renewed: rows.filter((c) => renewal(c) === 'Renewed').length,
            Expiring: rows.filter((c) => renewal(c) === 'Expiring').length,
            'Not renewed': rows.filter((c) => renewal(c) === 'Not renewed').length,
            'Pipeline value': money(
              rows
                .filter((c) => renewal(c) === 'Expiring')
                .reduce((s, c) => s + n(c.totalAmount), 0),
            ),
          },
        };
      }

      case 'satisfaction': {
        const [fb, rated] = await Promise.all([
          this.feedback.find({
            where: { feedbackType: In(['nps', 'rating']), createdAt: range },
            order: { createdAt: 'ASC' },
          }),
          this.requests.find({ where: { closedAt: range, customerRating: Not(IsNull()) } }),
        ]);
        const linked = new Set(fb.map((f) => f.meta?.serviceRequestId).filter(Boolean));
        const rows = [
          ...fb.map((f) => ({
            date: day(f.createdAt),
            kind: f.feedbackType === 'nps' ? 'NPS (0-10)' : 'Rating (1-5)',
            reference: f.reference,
            customer: f.customerName,
            score: n(f.score),
            comment: f.description ?? '',
          })),
          ...rated
            .filter((r) => r.customerRating !== null && !linked.has(r.id))
            .map((r) => ({
              date: day(r.closedAt),
              kind: 'Rating (1-5)',
              reference: r.requestNumber,
              customer: r.customerName,
              score: n(r.customerRating),
              comment: r.customerFeedback ?? '',
            })),
        ].sort((a, b) => a.date.localeCompare(b.date));
        const nps = rows.filter((r) => r.kind.startsWith('NPS'));
        const ratings = rows.filter((r) => r.kind.startsWith('Rating'));
        const promoters = nps.filter((r) => r.score >= 9).length;
        const detractors = nps.filter((r) => r.score <= 6).length;
        return {
          ...base,
          columns: [
            { key: 'date', header: 'Date' },
            { key: 'kind', header: 'Type' },
            { key: 'reference', header: 'Reference' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'score', header: 'Score', numeric: true },
            { key: 'comment', header: 'Comment', width: 3 },
          ],
          rows,
          summary: {
            'NPS responses': nps.length,
            NPS: nps.length ? Math.round(((promoters - detractors) / nps.length) * 100) : '—',
            Ratings: ratings.length,
            CSAT: ratings.length
              ? (ratings.reduce((s, r) => s + r.score, 0) / ratings.length).toFixed(2)
              : '—',
          },
        };
      }

      case 'trends': {
        const rows = await this.requests.find({ where: { requestDate: range, isActive: true } });
        const groups = new Map<string, ServiceRequestRecord[]>();
        for (const r of rows) {
          const k = `${r.requestType}|${r.issueCategory ?? 'Uncategorised'}`;
          groups.set(k, [...(groups.get(k) ?? []), r]);
        }
        const out = [...groups.entries()]
          .map(([k, list]) => {
            const [type, category] = k.split('|');
            const resolved = list.filter((r) => r.status === 'resolved' || r.status === 'closed');
            const res = resolved
              .map((r) => hours(r.requestDate, r.completedAt ?? r.closedAt))
              .filter((h): h is number => h !== null);
            return {
              type,
              category,
              count: list.length,
              open:
                list.length - resolved.length - list.filter((r) => r.status === 'cancelled').length,
              resolved: resolved.length,
              avgResolutionHours: res.length
                ? Math.round((res.reduce((a, b) => a + b, 0) / res.length) * 10) / 10
                : null,
            };
          })
          .sort((a, b) => b.count - a.count);
        return {
          ...base,
          columns: [
            { key: 'type', header: 'Request type' },
            { key: 'category', header: 'Issue category', width: 2 },
            { key: 'count', header: 'Requests', numeric: true },
            { key: 'open', header: 'Open', numeric: true },
            { key: 'resolved', header: 'Resolved', numeric: true },
            { key: 'avgResolutionHours', header: 'Avg resolution (h)', numeric: true },
          ],
          rows: out,
          summary: { Requests: rows.length, Categories: out.length },
        };
      }

      case 'billing': {
        const rows = await this.invoices.find({
          where: {
            invoiceDate: LessThanOrEqual(to),
            isActive: true,
            status: In(['posted', 'partially_paid']),
          },
          order: { dueDate: 'ASC' },
        });
        const bucket = (days: number) =>
          days <= 0
            ? 'Not due'
            : days <= 30
              ? '1-30'
              : days <= 60
                ? '31-60'
                : days <= 90
                  ? '61-90'
                  : '90+';
        const out = rows
          .filter((r) => n(r.balanceDue ?? r.grandTotal) > 0)
          .map((r) => {
            const due = r.dueDate ?? r.invoiceDate;
            const overdue = Math.floor((to.getTime() - new Date(due).getTime()) / DAY);
            return {
              number: r.invoiceNumber,
              customer: r.customerName,
              invoiceDate: day(r.invoiceDate),
              dueDate: day(due),
              daysOverdue: Math.max(overdue, 0),
              bucket: bucket(overdue),
              balance: money(n(r.balanceDue ?? r.grandTotal)),
            };
          });
        const sumBucket = (b: string) =>
          money(out.filter((r) => r.bucket === b).reduce((s, r) => s + r.balance, 0));
        return {
          ...base,
          subtitle: `As of ${day(to)}`,
          columns: [
            { key: 'number', header: 'Invoice' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'invoiceDate', header: 'Invoice date' },
            { key: 'dueDate', header: 'Due date' },
            { key: 'daysOverdue', header: 'Days overdue', numeric: true },
            { key: 'bucket', header: 'Ageing' },
            { key: 'balance', header: 'Balance', numeric: true },
          ],
          rows: out,
          summary: {
            'Unpaid invoices': out.length,
            Outstanding: money(out.reduce((s, r) => s + r.balance, 0)),
            'Not due': sumBucket('Not due'),
            '1-30 days': sumBucket('1-30'),
            '31-60 days': sumBucket('31-60'),
            '61-90 days': sumBucket('61-90'),
            '90+ days': sumBucket('90+'),
          },
        };
      }

      case 'warranty': {
        const rows = await this.claims.find({
          where: { claimDate: range, isActive: true },
          order: { claimDate: 'ASC' },
        });
        const decided = rows.filter(
          (r) => r.status === 'approved' || r.status === 'rejected' || r.status === 'closed',
        );
        return {
          ...base,
          columns: [
            { key: 'number', header: 'Claim' },
            { key: 'date', header: 'Date' },
            { key: 'warranty', header: 'Warranty' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'product', header: 'Product', width: 2 },
            { key: 'defect', header: 'Defect' },
            { key: 'status', header: 'Status' },
            { key: 'claimValue', header: 'Claim value', numeric: true },
            { key: 'approved', header: 'Approved', numeric: true },
          ],
          rows: rows.map((r) => ({
            number: r.claimNumber,
            date: day(r.claimDate),
            warranty: r.warrantyNumber ?? '',
            customer: r.customerName,
            product: r.productName ?? '',
            defect: r.defectType ?? '',
            status: r.status,
            claimValue: money(n(r.totalClaimValue)),
            approved: money(n(r.approvedAmount)),
          })),
          summary: {
            Claims: rows.length,
            'Approval rate': pct(
              rows.filter(
                (r) =>
                  r.status === 'approved' || (r.status === 'closed' && n(r.approvedAmount) > 0),
              ).length,
              decided.length,
            ),
            'Claim value': money(rows.reduce((s, r) => s + n(r.totalClaimValue), 0)),
            'Approved value': money(rows.reduce((s, r) => s + n(r.approvedAmount), 0)),
          },
        };
      }

      case 'installations': {
        const rows = await this.installations.find({
          where: { scheduledDate: range, isActive: true },
          order: { scheduledDate: 'ASC' },
        });
        const done = rows.filter((r) => r.status === 'completed' || r.status === 'handed_over');
        const onTime = (r: InstallationRecord) =>
          !!r.actualEndDate &&
          !!r.scheduledDate &&
          new Date(r.actualEndDate).getTime() <= new Date(r.scheduledDate).getTime() + DAY;
        const durations = done
          .map((r) => hours(r.actualStartDate, r.actualEndDate))
          .filter((h): h is number => h !== null);
        const rated = done.filter((r) => r.customerRating !== null);
        return {
          ...base,
          columns: [
            { key: 'number', header: 'Installation' },
            { key: 'customer', header: 'Customer', width: 2 },
            { key: 'city', header: 'City' },
            { key: 'lead', header: 'Lead technician' },
            { key: 'scheduled', header: 'Scheduled' },
            { key: 'completed', header: 'Completed' },
            { key: 'status', header: 'Status' },
            { key: 'onTime', header: 'On time' },
            { key: 'rating', header: 'Rating', numeric: true },
          ],
          rows: rows.map((r) => ({
            number: r.installationNumber,
            customer: r.customerName,
            city: r.city ?? '',
            lead: r.leadTechnician ?? '',
            scheduled: day(r.scheduledDate),
            completed: day(r.actualEndDate),
            status: r.status,
            onTime: r.actualEndDate ? (onTime(r) ? 'Yes' : 'No') : '',
            rating: r.customerRating,
          })),
          summary: {
            Scheduled: rows.length,
            Completed: done.length,
            'On-time rate': pct(done.filter(onTime).length, done.length),
            'Avg installation time (h)': durations.length
              ? (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)
              : '—',
            'Avg rating': rated.length
              ? (rated.reduce((s, r) => s + n(r.customerRating), 0) / rated.length).toFixed(2)
              : '—',
          },
        };
      }
    }
  }

  async render(template: string, from: Date, to: Date, format: string) {
    const def = await this.build(template, from, to);
    const fmt: ReportFormat = normalizeFormat(format);
    return { def, format: fmt, buffer: await renderReport(def, fmt) };
  }

  // ─── saved / scheduled reports ─────────────────────────────────────────────

  list() {
    return this.schedules.find({ order: { createdAt: 'DESC' } });
  }

  async get(id: string) {
    const s = await this.schedules.findOne({ where: { id } });
    if (!s) throw new NotFoundException('Report not found');
    return s;
  }

  async create(dto: CreateReportScheduleDto, actor: string | null) {
    const frequency = dto.frequency ?? 'on_demand';
    const row = this.schedules.create({
      name: dto.name.trim(),
      template: dto.template,
      description: dto.description?.trim() || null,
      frequency,
      format: dto.format ?? 'pdf',
      periodDays: dto.periodDays ?? 30,
      recipients: dto.recipients ?? [],
      isActive: dto.isActive ?? true,
      nextRunAt: nextRunAfter(frequency, new Date()),
      createdBy: actor,
    });
    return this.schedules.save(row);
  }

  async update(id: string, dto: UpdateReportScheduleDto) {
    const s = await this.get(id);
    const frequencyChanged = dto.frequency !== undefined && dto.frequency !== s.frequency;
    Object.assign(s, {
      ...dto,
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
    });
    if (frequencyChanged || (dto.isActive && !s.nextRunAt)) {
      s.nextRunAt = nextRunAfter(s.frequency, s.lastGeneratedAt ?? new Date());
      if (s.nextRunAt && s.nextRunAt < new Date())
        s.nextRunAt = nextRunAfter(s.frequency, new Date());
    }
    return this.schedules.save(s);
  }

  async duplicate(id: string, actor: string | null) {
    const s = await this.get(id);
    return this.create(
      {
        name: `${s.name} (copy)`.slice(0, 200),
        template: s.template as ReportTemplateKey,
        description: s.description ?? undefined,
        frequency: s.frequency,
        format: s.format,
        periodDays: s.periodDays,
        recipients: s.recipients,
        isActive: false,
      },
      actor,
    );
  }

  async remove(id: string) {
    const s = await this.get(id);
    await this.schedules.remove(s);
    return { id, deleted: true };
  }

  /** The period a saved report covers when run now. */
  periodFor(s: ReportSchedule, now = new Date()) {
    return { from: new Date(now.getTime() - s.periodDays * DAY), to: now };
  }

  /** Render a saved report in its own format, without emailing it. */
  async download(id: string) {
    const s = await this.get(id);
    const { from, to } = this.periodFor(s);
    const out = await this.render(s.template, from, to, s.format);
    return { ...out, schedule: s };
  }

  /**
   * Run a saved report now: build it, email it to its recipients and record
   * the run. A schedule's next run moves on from now.
   */
  async run(id: string) {
    const s = await this.get(id);
    const now = new Date();
    const { from, to } = this.periodFor(s, now);
    let sent = 0;
    try {
      const def = await this.build(s.template, from, to);
      for (const recipient of s.recipients ?? []) {
        if (
          await this.email.sendMail(
            recipient,
            `After-sales report: ${s.name}`,
            this.html(s, def),
            renderCsv(def).toString('utf8'),
          )
        ) {
          sent += 1;
        }
      }
      s.lastRowCount = def.rows.length;
      s.lastError =
        s.recipients?.length && sent === 0 ? 'The report email could not be sent' : null;
    } catch (err) {
      s.lastError = err instanceof Error ? err.message : String(err);
      throw err;
    } finally {
      s.lastGeneratedAt = now;
      if (s.frequency !== 'on_demand') s.nextRunAt = nextRunAfter(s.frequency, now);
      await this.schedules.save(s);
    }
    return { ...s, emailed: sent, recipients: s.recipients };
  }

  private html(s: ReportSchedule, def: ReportDefinition): string {
    const cell = (v: unknown) => escapeHtml(v === null || v === undefined ? '' : String(v));
    const head = def.columns
      .map(
        (c) =>
          `<th style="text-align:left;padding:4px;border-bottom:1px solid #ccc">${cell(c.header)}</th>`,
      )
      .join('');
    const body = def.rows
      .slice(0, 200)
      .map(
        (r) =>
          `<tr>${def.columns.map((c) => `<td style="padding:4px">${cell(r[c.key])}</td>`).join('')}</tr>`,
      )
      .join('');
    const summary = Object.entries(def.summary ?? {})
      .map(([k, v]) => `<li><strong>${cell(k)}:</strong> ${cell(v)}</li>`)
      .join('');
    const more =
      def.rows.length > 200
        ? `<p>Showing 200 of ${def.rows.length} rows. Download the full report from the reports centre.</p>`
        : '';
    return `<h2>${cell(s.name)}</h2><p>${cell(def.title)} — ${cell(def.subtitle ?? '')}</p><ul>${summary}</ul>
<table style="border-collapse:collapse;font-size:12px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${more}`;
  }

  /** Hourly: run every active scheduled report whose next run has passed, in its own company. */
  @Cron(CronExpression.EVERY_HOUR)
  @RunOncePerSchedule('after-sales-service.runDue')
  async runDue(): Promise<void> {
    let due: ReportSchedule[];
    try {
      due = await this.schedules.find({
        where: {
          isActive: true,
          frequency: Not('on_demand'),
          nextRunAt: LessThanOrEqual(new Date()),
        },
        take: 100,
      });
    } catch (err) {
      this.logger.error(`After-sales report scan failed: ${(err as Error)?.message}`);
      return;
    }
    for (const s of due) {
      // A report with no company would read every company's records: never run it unattended.
      if (!s.companyId) continue;
      await TenantContext.run(
        {
          companyId: s.companyId,
          userId: 'system',
          username: 'report-scheduler',
          isSystemAdmin: false,
        },
        async () => {
          try {
            await this.run(s.id);
          } catch (err) {
            this.logger.error(
              `After-sales report ${s.id} (${s.name}) failed: ${(err as Error)?.message}`,
            );
          }
        },
      );
    }
  }
}
