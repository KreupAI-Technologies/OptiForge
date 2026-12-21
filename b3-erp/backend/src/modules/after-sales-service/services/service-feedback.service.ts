import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import { ServiceFeedback } from '../entities/service-feedback.entity';
import { ServiceRequestRecord } from '../entities/service-request-record.entity';

const actor = () => TenantContext.current()?.username ?? 'system';

export const COMPLAINT_STATUSES = [
  'open',
  'acknowledged',
  'in_progress',
  'resolved',
  'closed',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
export const COMPLAINT_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
export const SURVEY_STATUSES = ['draft', 'active', 'closed'] as const;

export interface CustomerRef {
  customerId?: string;
  customerName?: string;
  email?: string;
  phone?: string;
}

export interface ComplaintInput extends CustomerRef {
  subject: string;
  description?: string;
  category?: string;
  priority?: string;
  serviceRequestId?: string;
  assignedTo?: string;
}

export interface RatingInput extends CustomerRef {
  score: number;
  comment?: string;
  serviceRequestId?: string;
  serviceType?: string;
  technician?: string;
}

export interface NpsInput extends CustomerRef {
  score: number;
  comment?: string;
  serviceType?: string;
  region?: string;
}

export interface SurveyInput {
  title: string;
  description?: string;
  category?: string;
  audience?: string;
  questions: string[];
  startDate?: string;
  endDate?: string;
}

export interface SurveyResponseInput extends CustomerRef {
  score: number;
  answers?: string[];
  comment?: string;
}

/**
 * Customer feedback in as_service_feedback, one row per item, told apart by
 * feedbackType: complaints with their handling workflow, service ratings
 * (1-5), NPS responses (0-10) and surveys with their responses.
 *
 *   complaint: open -> acknowledged -> in_progress -> resolved -> closed;
 *              resolved/closed -> reopened (in_progress)
 *   survey:    draft -> active -> closed
 */
@Injectable()
export class ServiceFeedbackService {
  constructor(
    @InjectRepository(ServiceFeedback) private readonly repo: Repository<ServiceFeedback>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    @InjectRepository(ServiceRequestRecord)
    private readonly requests: Repository<ServiceRequestRecord>,
  ) {}

  // ─── complaints ────────────────────────────────────────────────────────────

  async getComplaints() {
    const rows = await this.repo.find({
      where: { feedbackType: 'complaint' },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => this.complaintView(r));
  }

  async createComplaint(input: ComplaintInput) {
    const who = await this.customer(input);
    if (input.priority && !(COMPLAINT_PRIORITIES as readonly string[]).includes(input.priority)) {
      throw new BadRequestException(`Priority must be one of ${COMPLAINT_PRIORITIES.join(', ')}`);
    }
    let requestNumber: string | null = null;
    if (input.serviceRequestId) {
      const sr = await this.requests.findOne({ where: { id: input.serviceRequestId } });
      if (!sr) throw new BadRequestException('Service request not found');
      if (
        sr.customerId
          ? sr.customerId !== who.customerId
          : sr.customerName?.trim().toLowerCase() !== who.customerName.trim().toLowerCase()
      ) {
        throw new BadRequestException(
          `Service request ${sr.requestNumber} belongs to ${sr.customerName}, not ${who.customerName}`,
        );
      }
      requestNumber = sr.requestNumber;
    }
    const row = this.repo.create({
      feedbackType: 'complaint',
      reference: await nextDocumentNumber(this.repo, 'reference', { prefix: 'CMP-', width: 4 }),
      customerName: who.customerName,
      subject: input.subject.trim(),
      description: input.description?.trim() || null,
      category: input.category?.trim() || 'General',
      priority: input.priority ?? 'medium',
      status: 'open',
      assignedTo: input.assignedTo?.trim() || null,
      meta: {
        customerId: who.customerId,
        email: who.email,
        phone: who.phone,
        serviceRequestId: input.serviceRequestId ?? null,
        serviceRequestNumber: requestNumber,
        history: [this.event('raised', null, 'open')],
      },
    } as Partial<ServiceFeedback>);
    return this.complaintView(await this.repo.save(row));
  }

  async acknowledge(id: string) {
    return this.move(id, ['open'], 'acknowledged', 'acknowledged', (m) => ({
      ...m,
      acknowledgedAt: new Date().toISOString(),
    }));
  }

  async assignComplaint(id: string, assignedTo: string) {
    const r = await this.complaint(id);
    this.expect(r, ['open', 'acknowledged', 'in_progress'], 'assign');
    r.assignedTo = assignedTo.trim();
    r.meta = {
      ...r.meta,
      history: [
        ...(r.meta?.history ?? []),
        this.event('assigned', r.status, r.status, r.assignedTo),
      ],
    };
    return this.complaintView(await this.repo.save(r));
  }

  async startComplaint(id: string) {
    return this.move(id, ['open', 'acknowledged'], 'in_progress', 'investigating', (m) => ({
      ...m,
      acknowledgedAt: m.acknowledgedAt ?? new Date().toISOString(),
    }));
  }

  async resolveComplaint(id: string, resolution: string) {
    return this.move(
      id,
      ['acknowledged', 'in_progress'],
      'resolved',
      'resolved',
      (m) => ({
        ...m,
        acknowledgedAt: m.acknowledgedAt ?? new Date().toISOString(),
        resolvedAt: new Date().toISOString(),
        resolvedBy: actor(),
        resolution: resolution.trim(),
      }),
      resolution,
    );
  }

  async closeComplaint(id: string, note?: string) {
    return this.move(
      id,
      ['resolved'],
      'closed',
      'closed',
      (m) => ({ ...m, closedAt: new Date().toISOString() }),
      note,
    );
  }

  async reopenComplaint(id: string, reason: string) {
    return this.move(
      id,
      ['resolved', 'closed'],
      'in_progress',
      'reopened',
      (m) => ({
        ...m,
        resolvedAt: null,
        closedAt: null,
        reopenCount: (m.reopenCount ?? 0) + 1,
      }),
      reason,
    );
  }

  // ─── ratings ───────────────────────────────────────────────────────────────

  /** Ratings recorded here plus the ratings customers gave when their service request closed. */
  async getRatings() {
    const [rows, closed] = await Promise.all([
      this.repo.find({ where: { feedbackType: 'rating' }, order: { createdAt: 'DESC' } }),
      this.requests.find({ where: { customerRating: Not(IsNull()) }, order: { closedAt: 'DESC' } }),
    ]);
    const own = rows.map((r) => ({
      id: r.id,
      source: 'feedback' as const,
      reference: r.reference,
      customerName: r.customerName,
      score: Number(r.score),
      comment: r.description,
      serviceType: r.serviceType,
      technician: r.assignedTo,
      serviceRequestId: r.meta?.serviceRequestId ?? null,
      serviceRequestNumber: r.meta?.serviceRequestNumber ?? null,
      date: r.createdAt,
    }));
    const linked = new Set(own.map((r) => r.serviceRequestId).filter(Boolean));
    const fromRequests = closed
      .filter((s) => !linked.has(s.id))
      .map((s) => ({
        id: `sr-${s.id}`,
        source: 'service_request' as const,
        reference: s.requestNumber,
        customerName: s.customerName,
        score: Number(s.customerRating),
        comment: s.customerFeedback,
        serviceType: s.requestType,
        technician: s.assignedTechnician,
        serviceRequestId: s.id,
        serviceRequestNumber: s.requestNumber,
        date: s.closedAt ?? s.updatedAt,
      }));
    return [...own, ...fromRequests].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }

  async createRating(input: RatingInput) {
    this.score(input.score, 1, 5);
    let who: Awaited<ReturnType<ServiceFeedbackService['customer']>>;
    let meta: Record<string, any> = {};
    let serviceType = input.serviceType ?? null;
    let technician = input.technician?.trim() || null;
    if (input.serviceRequestId) {
      const sr = await this.requests.findOne({ where: { id: input.serviceRequestId } });
      if (!sr) throw new BadRequestException('Service request not found');
      who = {
        customerId: sr.customerId,
        customerName: sr.customerName,
        email: sr.customerEmail,
        phone: sr.customerPhone,
      };
      serviceType = serviceType ?? sr.requestType;
      technician = technician ?? sr.assignedTechnician;
      meta = { serviceRequestId: sr.id, serviceRequestNumber: sr.requestNumber };
    } else who = await this.customer(input);
    const row = this.repo.create({
      feedbackType: 'rating',
      reference: await nextDocumentNumber(this.repo, 'reference', { prefix: 'RAT-', width: 4 }),
      customerName: who.customerName,
      score: input.score,
      description: input.comment?.trim() || null,
      serviceType,
      assignedTo: technician,
      status: 'recorded',
      meta: { ...meta, customerId: who.customerId, email: who.email, recordedBy: actor() },
    } as Partial<ServiceFeedback>);
    await this.repo.save(row);
    return (await this.getRatings()).find((r) => r.id === row.id);
  }

  // ─── NPS ───────────────────────────────────────────────────────────────────

  async getNps() {
    const rows = await this.repo.find({
      where: { feedbackType: 'nps' },
      order: { createdAt: 'DESC' },
    });
    const responses = rows.map((r) => ({
      id: r.id,
      reference: r.reference,
      customerName: r.customerName,
      score: Number(r.score),
      category: npsCategory(Number(r.score)),
      comment: r.description,
      serviceType: r.serviceType,
      region: r.region,
      date: r.createdAt,
    }));
    const n = responses.length;
    const promoters = responses.filter((r) => r.category === 'promoter').length;
    const detractors = responses.filter((r) => r.category === 'detractor').length;
    return {
      responses,
      summary: {
        responses: n,
        promoters,
        passives: n - promoters - detractors,
        detractors,
        nps: n ? Math.round(((promoters - detractors) / n) * 100) : null,
        averageScore: n
          ? Math.round((responses.reduce((s, r) => s + r.score, 0) / n) * 10) / 10
          : null,
      },
    };
  }

  async createNps(input: NpsInput) {
    this.score(input.score, 0, 10);
    const who = await this.customer(input);
    const row = this.repo.create({
      feedbackType: 'nps',
      reference: await nextDocumentNumber(this.repo, 'reference', { prefix: 'NPS-', width: 4 }),
      customerName: who.customerName,
      score: input.score,
      category: npsCategory(input.score),
      description: input.comment?.trim() || null,
      serviceType: input.serviceType ?? null,
      region: input.region?.trim() || null,
      status: 'recorded',
      meta: { customerId: who.customerId, email: who.email, recordedBy: actor() },
    } as Partial<ServiceFeedback>);
    await this.repo.save(row);
    return (await this.getNps()).responses.find((r) => r.id === row.id);
  }

  // ─── surveys ───────────────────────────────────────────────────────────────

  async getSurveys() {
    const [surveys, responses] = await Promise.all([
      this.repo.find({ where: { feedbackType: 'survey' }, order: { createdAt: 'DESC' } }),
      this.repo.find({ where: { feedbackType: 'survey_response' } }),
    ]);
    return surveys.map((s) =>
      this.surveyView(
        s,
        responses.filter((r) => r.meta?.surveyId === s.id),
      ),
    );
  }

  async getSurvey(id: string) {
    const s = await this.survey(id);
    const responses = await this.repo.find({
      where: { feedbackType: 'survey_response' },
      order: { createdAt: 'DESC' },
    });
    const mine = responses.filter((r) => r.meta?.surveyId === s.id);
    return {
      ...this.surveyView(s, mine),
      responseList: mine.map((r) => ({
        id: r.id,
        customerName: r.customerName,
        score: Number(r.score),
        answers: r.meta?.answers ?? [],
        comment: r.description,
        date: r.createdAt,
      })),
    };
  }

  async createSurvey(input: SurveyInput) {
    const questions = this.questions(input.questions);
    const row = this.repo.create({
      feedbackType: 'survey',
      reference: await nextDocumentNumber(this.repo, 'reference', { prefix: 'SUR-', width: 4 }),
      subject: input.title.trim(),
      description: input.description?.trim() || null,
      category: input.category?.trim() || 'Service Quality',
      serviceType: input.audience ?? 'customer',
      status: 'draft',
      meta: {
        questions,
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
        createdBy: actor(),
      },
    } as Partial<ServiceFeedback>);
    return this.getSurvey((await this.repo.save(row)).id);
  }

  async updateSurvey(id: string, input: Partial<SurveyInput>) {
    const s = await this.survey(id);
    if (s.status === 'closed') throw new BadRequestException('A closed survey cannot be changed');
    if (input.questions && s.status !== 'draft')
      throw new BadRequestException('Questions can only change while the survey is a draft');
    if (input.title !== undefined) s.subject = input.title.trim();
    if (input.description !== undefined) s.description = input.description.trim() || (null as any);
    if (input.category !== undefined) s.category = input.category.trim();
    if (input.audience !== undefined) s.serviceType = input.audience;
    s.meta = {
      ...s.meta,
      ...(input.questions ? { questions: this.questions(input.questions) } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
    };
    await this.repo.save(s);
    return this.getSurvey(id);
  }

  async activateSurvey(id: string) {
    const s = await this.survey(id);
    if (s.status !== 'draft') throw new BadRequestException(`The survey is already ${s.status}`);
    s.status = 'active';
    s.meta = {
      ...s.meta,
      startDate: s.meta?.startDate ?? new Date().toISOString().slice(0, 10),
      activatedAt: new Date().toISOString(),
    };
    await this.repo.save(s);
    return this.getSurvey(id);
  }

  async closeSurvey(id: string) {
    const s = await this.survey(id);
    if (s.status !== 'active') throw new BadRequestException('Only an active survey can be closed');
    s.status = 'closed';
    s.meta = { ...s.meta, closedAt: new Date().toISOString() };
    await this.repo.save(s);
    return this.getSurvey(id);
  }

  async recordSurveyResponse(id: string, input: SurveyResponseInput) {
    const s = await this.survey(id);
    if (s.status !== 'active')
      throw new BadRequestException('Responses can only be recorded while the survey is active');
    this.score(input.score, 1, 5);
    const who = await this.customer(input);
    const questions: string[] = s.meta?.questions ?? [];
    const answers = (input.answers ?? [])
      .slice(0, questions.length)
      .map((a) => String(a ?? '').trim());
    await this.repo.save(
      this.repo.create({
        feedbackType: 'survey_response',
        reference: s.reference,
        customerName: who.customerName,
        score: input.score,
        description: input.comment?.trim() || null,
        status: 'recorded',
        meta: { surveyId: s.id, answers, customerId: who.customerId, recordedBy: actor() },
      } as Partial<ServiceFeedback>),
    );
    return this.getSurvey(id);
  }

  /** Headline numbers for the feedback pages. */
  async summary() {
    const [complaints, ratings, nps] = await Promise.all([
      this.getComplaints(),
      this.getRatings(),
      this.getNps(),
    ]);
    const open = complaints.filter((c) => !['resolved', 'closed'].includes(c.status));
    return {
      openComplaints: open.length,
      criticalOpenComplaints: open.filter((c) => c.priority === 'critical').length,
      averageRating: ratings.length
        ? Math.round((ratings.reduce((s, r) => s + r.score, 0) / ratings.length) * 10) / 10
        : null,
      ratings: ratings.length,
      nps: nps.summary.nps,
    };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private async customer(input: CustomerRef) {
    if (input.customerId) {
      const c = await this.customers.findOne({ where: { id: input.customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      return {
        customerId: c.id,
        customerName: c.customerName,
        email: input.email ?? (c as any).email ?? null,
        phone: input.phone ?? (c as any).phone ?? null,
      };
    }
    const name = input.customerName?.trim();
    if (!name) throw new BadRequestException('Pick the customer or enter their name');
    return {
      customerId: null,
      customerName: name,
      email: input.email ?? null,
      phone: input.phone ?? null,
    };
  }

  private score(v: number, min: number, max: number) {
    if (!Number.isInteger(v) || v < min || v > max)
      throw new BadRequestException(`Score must be a whole number from ${min} to ${max}`);
  }

  private questions(qs: string[]) {
    const out = (qs ?? []).map((q) => String(q).trim()).filter(Boolean);
    if (!out.length) throw new BadRequestException('Add at least one question');
    return out;
  }

  private event(action: string, from: string | null, to: string | null, notes?: string | null) {
    return { action, from, to, notes: notes ?? null, by: actor(), at: new Date().toISOString() };
  }

  private async complaint(id: string) {
    const r = await this.repo.findOne({ where: { id, feedbackType: 'complaint' } });
    if (!r) throw new NotFoundException(`Complaint ${id} not found`);
    return r;
  }

  private async survey(id: string) {
    const r = await this.repo.findOne({ where: { id, feedbackType: In(['survey']) } });
    if (!r) throw new NotFoundException(`Survey ${id} not found`);
    return r;
  }

  private expect(r: ServiceFeedback, allowed: string[], verb: string) {
    if (!allowed.includes(r.status))
      throw new BadRequestException(
        `Cannot ${verb} a complaint that is ${r.status.replace('_', ' ')}`,
      );
  }

  private async move(
    id: string,
    from: ComplaintStatus[],
    to: ComplaintStatus,
    action: string,
    meta: (m: Record<string, any>) => Record<string, any>,
    notes?: string | null,
  ) {
    const r = await this.complaint(id);
    const verbs: Record<string, string> = {
      acknowledged: 'acknowledge',
      investigating: 'start work on',
      resolved: 'resolve',
      closed: 'close',
      reopened: 'reopen',
    };
    this.expect(r, from, verbs[action] ?? action);
    const prev = r.status;
    r.status = to;
    const m = meta(r.meta ?? {});
    r.meta = { ...m, history: [...(m.history ?? []), this.event(action, prev, to, notes)] };
    return this.complaintView(await this.repo.save(r));
  }

  private complaintView(r: ServiceFeedback) {
    const m = r.meta ?? {};
    const hours = (a?: string | null) =>
      a
        ? Math.round(((new Date(a).getTime() - new Date(r.createdAt).getTime()) / 3_600_000) * 10) /
          10
        : null;
    return {
      id: r.id,
      reference: r.reference,
      subject: r.subject,
      description: r.description,
      customerId: m.customerId ?? null,
      customerName: r.customerName,
      email: m.email ?? null,
      phone: m.phone ?? null,
      category: r.category,
      priority: r.priority,
      status: r.status,
      assignedTo: r.assignedTo,
      serviceRequestId: m.serviceRequestId ?? null,
      serviceRequestNumber: m.serviceRequestNumber ?? null,
      resolution: m.resolution ?? null,
      responseHours: hours(m.acknowledgedAt),
      resolutionHours: hours(m.resolvedAt),
      reopenCount: m.reopenCount ?? 0,
      history: m.history ?? [],
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  private surveyView(s: ServiceFeedback, responses: ServiceFeedback[]) {
    const scores = responses.map((r) => Number(r.score)).filter((x) => !Number.isNaN(x));
    return {
      id: s.id,
      reference: s.reference,
      title: s.subject,
      description: s.description,
      category: s.category,
      audience: s.serviceType,
      status: s.status,
      questions: (s.meta?.questions as string[]) ?? [],
      startDate: s.meta?.startDate ?? null,
      endDate: s.meta?.endDate ?? null,
      createdBy: s.meta?.createdBy ?? null,
      responses: responses.length,
      averageScore: scores.length
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
        : null,
      createdAt: s.createdAt,
    };
  }
}

export function npsCategory(score: number): 'promoter' | 'passive' | 'detractor' {
  return score >= 9 ? 'promoter' : score >= 7 ? 'passive' : 'detractor';
}
