import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import {
  CreateOnboardingApplicationDto,
  RequestOnboardingDocumentsDto,
  UpdateOnboardingApplicationDto,
  UpdateOnboardingDocumentDto,
} from '../dto/supplier-onboarding.dto';
import {
  OnboardingDocument,
  SupplierOnboardingApplication,
} from '../entities/supplier-onboarding-application.entity';
import type { ProcurementVendor } from './vendor.service';
import { VendorService } from './vendor.service';

/** The stages an application walks through before the approval decision. */
export const ONBOARDING_STAGES = [
  'submitted',
  'screening',
  'documentation',
  'verification',
  'approval',
] as const;
const TERMINAL = ['approved', 'rejected'];

export const STANDARD_ONBOARDING_DOCUMENTS: Array<{ name: string; required: boolean }> = [
  { name: 'Certificate of Incorporation / Business Registration', required: true },
  { name: 'GST Registration Certificate', required: true },
  { name: 'PAN Card', required: true },
  { name: 'Bank Details (cancelled cheque)', required: true },
  { name: 'Signed Supplier Code of Conduct / NDA', required: true },
  { name: 'Quality Certification (e.g. ISO 9001)', required: false },
  { name: 'Latest Financial Statements', required: false },
];

function actor(): string | null {
  const ctx = TenantContext.current();
  return ctx?.username ?? ctx?.userId ?? null;
}

/**
 * Supplier onboarding: an application collects the supplier's details and
 * documents, is screened, documented, verified and then approved or
 * rejected. Approval creates the supplier in the vendor master through
 * VendorService (never by writing the vendor table directly).
 */
@Injectable()
export class SupplierOnboardingService {
  constructor(
    @InjectRepository(SupplierOnboardingApplication)
    private readonly repo: Repository<SupplierOnboardingApplication>,
    private readonly vendors: VendorService,
  ) {}

  private company(companyId?: string): string {
    return companyOr(companyId, 'default');
  }

  async findAll(
    companyId: string,
    filters?: { status?: string; search?: string },
  ): Promise<SupplierOnboardingApplication[]> {
    const qb = this.repo
      .createQueryBuilder('a')
      .where('a.companyId = :companyId', { companyId: this.company(companyId) })
      .orderBy('a.createdAt', 'DESC');
    if (filters?.status) {
      qb.andWhere('a.status IN (:...statuses)', { statuses: filters.status.split(',') });
    }
    if (filters?.search) {
      qb.andWhere(
        '(a.companyName ILIKE :s OR a.applicationNumber ILIKE :s OR a.contactName ILIKE :s OR a.email ILIKE :s)',
        { s: `%${filters.search}%` },
      );
    }
    return qb.getMany();
  }

  async findOne(companyId: string, id: string): Promise<SupplierOnboardingApplication> {
    const app = await this.repo.findOne({ where: { id, companyId: this.company(companyId) } });
    if (!app) throw new NotFoundException(`Onboarding application ${id} not found`);
    return app;
  }

  async create(
    companyId: string,
    dto: CreateOnboardingApplicationDto,
  ): Promise<SupplierOnboardingApplication> {
    const company = this.company(companyId);
    const { requiredDocuments, ...details } = dto;
    const applicationNumber = await nextDocumentNumber(this.repo, 'applicationNumber', {
      companyId: company,
      format: (n) => `SOA-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
    });
    const by = actor();
    const documents: OnboardingDocument[] = (
      requiredDocuments?.length
        ? requiredDocuments.map((name) => ({ name, required: true }))
        : STANDARD_ONBOARDING_DOCUMENTS
    ).map((d) => ({ ...d, status: 'pending' }));
    return this.repo.save(
      this.repo.create({
        ...details,
        companyId: company,
        applicationNumber,
        status: 'submitted',
        documents,
        createdBy: by,
        history: [{ from: null, to: 'submitted', at: new Date().toISOString(), by }],
      }),
    );
  }

  private assertOpen(app: SupplierOnboardingApplication): void {
    if (TERMINAL.includes(app.status)) {
      throw new BadRequestException(
        `Application ${app.applicationNumber} is already ${app.status}`,
      );
    }
  }

  async update(
    companyId: string,
    id: string,
    dto: UpdateOnboardingApplicationDto,
  ): Promise<SupplierOnboardingApplication> {
    const app = await this.findOne(companyId, id);
    this.assertOpen(app);
    Object.assign(app, dto);
    return this.repo.save(app);
  }

  private log(app: SupplierOnboardingApplication, to: string, notes?: string | null): void {
    app.history = [
      ...(Array.isArray(app.history) ? app.history : []),
      { from: app.status, to, at: new Date().toISOString(), by: actor(), notes: notes ?? null },
    ];
    app.status = to;
  }

  /**
   * Moves the application to its next stage. Verification needs every
   * required document received; approval needs them verified and a risk score.
   */
  async advance(
    companyId: string,
    id: string,
    notes?: string,
  ): Promise<SupplierOnboardingApplication> {
    const app = await this.findOne(companyId, id);
    this.assertOpen(app);
    const idx = ONBOARDING_STAGES.indexOf(app.status as (typeof ONBOARDING_STAGES)[number]);
    if (idx < 0 || idx === ONBOARDING_STAGES.length - 1) {
      throw new BadRequestException('The application is awaiting the approval decision');
    }
    const next = ONBOARDING_STAGES[idx + 1];
    const required = (app.documents ?? []).filter((d) => d.required);
    if (next === 'verification') {
      const missing = required.filter((d) => !['received', 'verified'].includes(d.status));
      if (missing.length) {
        throw new BadRequestException(
          `Required documents not received: ${missing.map((d) => d.name).join(', ')}`,
        );
      }
    }
    if (next === 'approval') {
      const unverified = required.filter((d) => d.status !== 'verified');
      if (unverified.length) {
        throw new BadRequestException(
          `Required documents not verified: ${unverified.map((d) => d.name).join(', ')}`,
        );
      }
      if (app.riskScore === null || app.riskScore === undefined) {
        throw new BadRequestException('Record a risk score before sending for approval');
      }
    }
    this.log(app, next, notes);
    return this.repo.save(app);
  }

  async requestDocuments(
    companyId: string,
    id: string,
    dto: RequestOnboardingDocumentsDto,
  ): Promise<SupplierOnboardingApplication> {
    const app = await this.findOne(companyId, id);
    this.assertOpen(app);
    const names = dto.documents?.length
      ? dto.documents
      : (app.documents ?? [])
          .filter((d) => d.required && !['received', 'verified'].includes(d.status))
          .map((d) => d.name);
    if (!names.length) throw new BadRequestException('Every required document has been received');
    const now = new Date().toISOString();
    const by = actor();
    const docs = [...(app.documents ?? [])];
    for (const name of names) {
      const doc = docs.find((d) => d.name === name);
      if (doc) Object.assign(doc, { status: 'requested', updatedAt: now, updatedBy: by });
      else docs.push({ name, required: true, status: 'requested', updatedAt: now, updatedBy: by });
    }
    app.documents = docs;
    const note = `Requested: ${names.join(', ')}${dto.message ? ` — ${dto.message}` : ''}`;
    if (['submitted', 'screening'].includes(app.status)) this.log(app, 'documentation', note);
    else this.log(app, app.status, note);
    return this.repo.save(app);
  }

  async updateDocument(
    companyId: string,
    id: string,
    dto: UpdateOnboardingDocumentDto,
  ): Promise<SupplierOnboardingApplication> {
    const app = await this.findOne(companyId, id);
    this.assertOpen(app);
    const docs = [...(app.documents ?? [])];
    let doc = docs.find((d) => d.name === dto.name);
    if (!doc) {
      doc = { name: dto.name, required: dto.required ?? false, status: 'pending' };
      docs.push(doc);
    }
    if (
      dto.status === 'verified' &&
      !['received', 'verified'].includes(doc.status) &&
      !dto.reference &&
      !doc.reference
    ) {
      throw new BadRequestException(
        `Mark ${dto.name} received (with its reference) before verifying it`,
      );
    }
    Object.assign(doc, {
      status: dto.status,
      reference: dto.reference ?? doc.reference ?? null,
      expiryDate: dto.expiryDate ?? doc.expiryDate ?? null,
      required: dto.required ?? doc.required,
      updatedAt: new Date().toISOString(),
      updatedBy: actor(),
    });
    app.documents = docs;
    return this.repo.save(app);
  }

  /**
   * Approves the supplier: creates the vendor through VendorService, approves
   * it there, and links it to the application.
   */
  async approve(
    companyId: string,
    id: string,
    notes?: string,
  ): Promise<{ application: SupplierOnboardingApplication; vendor: ProcurementVendor }> {
    const company = this.company(companyId);
    const app = await this.findOne(company, id);
    if (app.status !== 'approval') {
      throw new BadRequestException('Only an application in the approval stage can be approved');
    }
    const created = await this.vendors.create(company, {
      legalName: app.companyName,
      gstNumber: app.gstNumber ?? undefined,
      panNumber: app.panNumber ?? undefined,
      contactPersons:
        app.contactName || app.email || app.phone
          ? [{ name: app.contactName, email: app.email, phone: app.phone, primary: true }]
          : [],
      addresses: app.address ? [{ type: 'registered', address: app.address }] : [],
      categories: app.category ? [app.category] : [],
      documents: (app.documents ?? [])
        .filter((d) => d.status === 'verified')
        .map((d) => ({
          name: d.name,
          reference: d.reference ?? null,
          expiryDate: d.expiryDate ?? null,
          verified: true,
        })),
      registeredDate: new Date(),
      notes: `Onboarded through application ${app.applicationNumber}${notes ? `: ${notes}` : ''}`,
    });
    const vendor = await this.vendors.approve(company, created.id);
    app.vendorId = vendor.id;
    app.decidedAt = new Date();
    app.decidedBy = actor();
    this.log(app, 'approved', notes);
    return { application: await this.repo.save(app), vendor };
  }

  async reject(
    companyId: string,
    id: string,
    reason: string,
  ): Promise<SupplierOnboardingApplication> {
    const app = await this.findOne(companyId, id);
    this.assertOpen(app);
    if (!reason?.trim())
      throw new BadRequestException('Give the reason for rejecting the application');
    app.rejectionReason = reason.trim();
    app.decidedAt = new Date();
    app.decidedBy = actor();
    this.log(app, 'rejected', reason.trim());
    return this.repo.save(app);
  }
}
