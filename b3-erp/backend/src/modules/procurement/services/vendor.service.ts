import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Vendor, VendorStatus } from '../entities/vendor.entity';

/**
 * A vendor as procurement screens see it: the company's one vendor master
 * (the record finance pays) with `legalName`, snake_case `status` and payment
 * terms as an object.
 */
export type ProcurementVendor = Omit<Vendor, 'status' | 'paymentTerms'> & {
  legalName: string;
  status: string;
  /** { netDays, paymentMethod, ... } when procurement gave them, else { terms, days }. */
  paymentTerms: Record<string, unknown>;
  /** The master's text form, e.g. "Net 30". */
  paymentTermsText: string | null;
};

/** Fields a client sends to /procurement/vendors (either shape). */
export type ProcurementVendorInput = Partial<Omit<Vendor, 'paymentTerms' | 'status'>> & {
  legalName?: string;
  status?: string;
  paymentTerms?: string | Record<string, unknown> | null;
};

const STATUSES = new Set<string>(Object.values(VendorStatus));

/** `on_hold` / `On Hold` / `ON HOLD` -> the master's `On Hold`. */
export function canonicalVendorStatus(value: string): VendorStatus {
  const s = String(value)
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
  if (!STATUSES.has(s)) {
    throw new BadRequestException(
      `Unknown vendor status "${value}"; use one of ${[...STATUSES].map(procurementStatus).join(', ')}`,
    );
  }
  return s as VendorStatus;
}

export function procurementStatus(value: string | null | undefined): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, '_');
}

const isObject = (v: unknown): v is Record<string, any> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string | undefined =>
  v === null || v === undefined || v === '' ? undefined : String(v);

@Injectable()
export class VendorService {
  constructor(
    @InjectRepository(Vendor)
    private vendorRepository: Repository<Vendor>,
  ) {}

  /** The procurement view of a master record. */
  toView(v: Vendor): ProcurementVendor {
    const days = Number(v.paymentTermsDays) || null;
    return {
      ...v,
      legalName: v.vendorName,
      status: procurementStatus(v.status),
      paymentTerms: v.paymentTermsDetail ?? {
        terms: v.paymentTerms ?? (days ? `Net ${days}` : null),
        days,
      },
      paymentTermsText: v.paymentTerms ?? null,
    };
  }

  /**
   * Maps procurement's shape onto master columns, and keeps the master's
   * single-value fields (primary contact, address, bank, terms) in step with
   * procurement's lists so finance sees the same vendor.
   */
  private toMaster(input: ProcurementVendorInput, existing?: Vendor): Partial<Vendor> {
    const { legalName, status, paymentTerms, ...rest } = input;
    const out: Partial<Vendor> = { ...rest };
    delete (out as Record<string, unknown>).id;
    delete (out as Record<string, unknown>).companyId;
    if (legalName !== undefined && rest.vendorName === undefined) out.vendorName = legalName;
    if (status !== undefined) out.status = canonicalVendorStatus(status);
    if (isObject(paymentTerms)) {
      out.paymentTermsDetail = paymentTerms;
      const n = Number(paymentTerms.netDays ?? paymentTerms.days);
      if (Number.isFinite(n) && n > 0) {
        out.paymentTermsDays = Math.round(n);
        out.paymentTerms = (
          typeof paymentTerms.terms === 'string' && paymentTerms.terms
            ? paymentTerms.terms
            : `Net ${Math.round(n)}`
        ).slice(0, 100);
      } else if (typeof paymentTerms.terms === 'string') {
        out.paymentTerms = paymentTerms.terms.slice(0, 100);
      }
    } else if (typeof paymentTerms === 'string' || paymentTerms === null) {
      out.paymentTerms =
        paymentTerms === null ? (null as unknown as string) : paymentTerms.slice(0, 100);
      const days = typeof paymentTerms === 'string' ? /(\d+)/.exec(paymentTerms) : null;
      if (days) out.paymentTermsDays = Number(days[1]);
    }
    const contacts = out.contactPersons ?? undefined;
    if (Array.isArray(contacts) && contacts.length) {
      const c = contacts.find((x) => isObject(x) && x.isPrimary) ?? contacts[0];
      if (isObject(c)) {
        out.contactPerson = text(c.name) ?? out.contactPerson ?? existing?.contactPerson;
        out.email = text(c.email) ?? out.email ?? existing?.email;
        out.phone = text(c.phone ?? c.mobile) ?? out.phone ?? existing?.phone;
      }
    }
    const addresses = out.addresses ?? undefined;
    if (Array.isArray(addresses) && addresses.length) {
      const a = addresses.find((x) => isObject(x) && x.type === 'registered') ?? addresses[0];
      if (isObject(a)) {
        const line = [a.addressLine1 ?? a.line1, a.addressLine2 ?? a.line2]
          .filter(Boolean)
          .join(', ');
        if (line) out.address = line;
        out.city = text(a.city) ?? out.city;
        out.state = text(a.state) ?? out.state;
        out.country = text(a.country) ?? out.country;
        out.zipCode = text(a.pinCode ?? a.zipCode) ?? out.zipCode;
      }
    }
    if (isObject(out.bankDetails)) {
      const b = out.bankDetails;
      out.bankName = text(b.bankName) ?? out.bankName;
      out.bankAccountNumber = text(b.accountNumber) ?? out.bankAccountNumber;
      out.ifscCode = text(b.ifscCode) ?? out.ifscCode;
    }
    if (Array.isArray(out.categories) && out.categories.length && !out.category) {
      out.category = String(out.categories[0]).slice(0, 100);
    }
    return out;
  }

  private async assertCodeFree(companyId: string, code: string, exceptId?: string) {
    const clash = await this.vendorRepository
      .createQueryBuilder('v')
      .where('v.companyId = :companyId', { companyId })
      .andWhere('lower(v.vendorCode) = lower(:code)', { code })
      .getOne();
    if (clash && clash.id !== exceptId) {
      throw new ConflictException(`Vendor code ${code} is already used by ${clash.vendorName}`);
    }
  }

  async create(companyId: string, data: ProcurementVendorInput): Promise<ProcurementVendor> {
    const fields = this.toMaster(data);
    if (!fields.vendorName?.trim()) {
      throw new BadRequestException('legalName (or vendorName) is required');
    }
    if (fields.vendorCode?.trim()) {
      fields.vendorCode = fields.vendorCode.trim();
      await this.assertCodeFree(companyId, fields.vendorCode);
    } else {
      fields.vendorCode = await nextDocumentNumber(this.vendorRepository, 'vendorCode', {
        prefix: 'VND-',
        width: 3,
        companyId,
      });
    }
    const entity = this.vendorRepository.create({
      status: VendorStatus.ACTIVE,
      registeredDate: new Date(),
      ...fields,
      companyId,
    });
    return this.toView(await this.vendorRepository.save(entity));
  }

  async findAll(
    companyId: string,
    filters?: { status?: string; search?: string },
  ): Promise<{ data: ProcurementVendor[]; total: number }> {
    const query = this.vendorRepository
      .createQueryBuilder('vendor')
      .where('vendor.companyId = :companyId', { companyId })
      .orderBy('vendor.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('vendor.status = :status', { status: canonicalVendorStatus(filters.status) });
    }
    if (filters?.search) {
      query.andWhere(
        '(vendor.vendorName ILIKE :search OR vendor.tradeName ILIKE :search OR vendor.vendorCode ILIKE :search OR vendor.gstNumber ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const [data, total] = await query.getManyAndCount();
    return { data: data.map((v) => this.toView(v)), total };
  }

  private async load(companyId: string, id: string): Promise<Vendor> {
    const entity = await this.vendorRepository.findOne({
      where: { id, companyId },
    });
    if (!entity) {
      throw new NotFoundException(`Vendor with ID ${id} not found`);
    }
    return entity;
  }

  async findOne(companyId: string, id: string): Promise<ProcurementVendor> {
    return this.toView(await this.load(companyId, id));
  }

  async update(
    companyId: string,
    id: string,
    data: ProcurementVendorInput,
  ): Promise<ProcurementVendor> {
    const entity = await this.load(companyId, id);
    const fields = this.toMaster(data, entity);
    if (fields.vendorCode !== undefined) {
      fields.vendorCode = String(fields.vendorCode).trim();
      if (!fields.vendorCode) throw new BadRequestException('vendorCode cannot be empty');
      if (fields.vendorCode.toLowerCase() !== entity.vendorCode.toLowerCase()) {
        await this.assertCodeFree(companyId, fields.vendorCode, id);
      }
    }
    if (fields.vendorName !== undefined && !String(fields.vendorName).trim()) {
      throw new BadRequestException('legalName (or vendorName) cannot be empty');
    }
    Object.assign(entity, fields);
    return this.toView(await this.vendorRepository.save(entity));
  }

  async approve(companyId: string, id: string, approvedBy?: string): Promise<ProcurementVendor> {
    const entity = await this.load(companyId, id);
    // A blacklisted or suspended supplier is reinstated deliberately, not by an approval click.
    if ([VendorStatus.BLACKLISTED, VendorStatus.SUSPENDED].includes(entity.status)) {
      throw new BadRequestException(`Vendor is ${entity.status}; reinstate it before approving`);
    }
    entity.status = VendorStatus.ACTIVE;
    entity.isApproved = true;
    entity.approvedAt = new Date();
    entity.approvedBy = approvedBy ?? TenantContext.current()?.username ?? entity.approvedBy;
    return this.toView(await this.vendorRepository.save(entity));
  }

  async requestDocuments(
    companyId: string,
    id: string,
    payload: {
      documents?: string[];
      message?: string;
      dueDate?: string;
      requestedBy?: string;
    },
  ): Promise<ProcurementVendor> {
    const entity = await this.load(companyId, id);
    const existing = Array.isArray(entity.documents) ? entity.documents : [];
    const request = {
      type: 'document_request',
      documents: payload?.documents ?? [],
      message: payload?.message ?? '',
      dueDate: payload?.dueDate ?? null,
      requestedBy: payload?.requestedBy ?? null,
      requestedAt: new Date().toISOString(),
      status: 'requested',
    };
    entity.documents = [...existing, request];
    // Move vendor into a documentation-pending state without overriding a terminal status
    if (
      [VendorStatus.ACTIVE, VendorStatus.INACTIVE, VendorStatus.PROSPECTIVE].includes(entity.status)
    ) {
      entity.status = VendorStatus.DOCUMENTATION_PENDING;
    }
    return this.toView(await this.vendorRepository.save(entity));
  }

  async completeOnboarding(
    companyId: string,
    id: string,
    payload?: { completedBy?: string; notes?: string },
  ): Promise<ProcurementVendor> {
    const entity = await this.load(companyId, id);
    entity.status = VendorStatus.ONBOARDED;
    entity.isApproved = true;
    entity.approvedAt = entity.approvedAt ?? new Date();
    if (payload?.completedBy && !entity.approvedBy) entity.approvedBy = payload.completedBy;
    if (!entity.registeredDate) {
      entity.registeredDate = new Date();
    }
    if (payload?.notes) {
      entity.notes = `${entity.notes ? entity.notes + '\n' : ''}Onboarding completed${
        payload.completedBy ? ' by ' + payload.completedBy : ''
      }: ${payload.notes}`;
    }
    return this.toView(await this.vendorRepository.save(entity));
  }

  async delete(companyId: string, id: string): Promise<void> {
    const entity = await this.load(companyId, id);
    if (Number(entity.outstandingPayables) > 0) {
      throw new BadRequestException(
        `Cannot delete vendor with outstanding payables of ${entity.outstandingPayables}`,
      );
    }
    await this.vendorRepository.remove(entity);
  }
}
