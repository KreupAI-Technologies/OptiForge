import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { PayrollTaxRecord } from '../entities/payroll-tax-record.entity';
import { Employee } from '../entities/employee.entity';
import { Department } from '../entities/department.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const round2 = (n: number) => Math.round(n * 100) / 100;
const noSelf = () => process.env.ALLOW_SELF_APPROVAL !== 'true';

/** Old-regime caps per section (Income-tax Act, salaried individual). */
export const SECTION_CAPS: Record<string, number> = {
  '80C': 150000,
  '80D': 75000,
  '80E': Infinity,
  '80G': Infinity,
  '24B': 200000,
  '80CCD1B': 50000,
  HRA: Infinity,
  OTHER: Infinity,
};
export const SECTIONS = Object.keys(SECTION_CAPS);

/** Indian financial year (April-March) of a month, as "2026-27". */
export function financialYearOf(year: number, month: number): string {
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Sum of amounts per section, each limited to its cap. */
export function cappedTotal(amounts: Record<string, number>): number {
  return round2(
    SECTIONS.reduce(
      (t, s) => t + Math.min(Math.max(0, Number(amounts?.[s]) || 0), SECTION_CAPS[s]),
      0,
    ),
  );
}

/**
 * Employee investment declarations (PayrollTaxRecord, category
 * 'declarations'), one per employee and financial year:
 * draft -> submitted (with proofs) -> verified (HR records the amount it
 * accepts per section against the proofs) -> approved (not by the verifier),
 * or rejected back to the employee with a reason. An approved old-regime
 * declaration lowers the employee's taxable income in the payroll run, so
 * TDS on the next slip uses the verified deductions.
 */
@Injectable()
export class PayrollTaxDeclarationService {
  constructor(
    @InjectRepository(PayrollTaxRecord)
    private readonly repo: Repository<PayrollTaxRecord>,
  ) {}

  async list(financialYear?: string, status?: string): Promise<PayrollTaxRecord[]> {
    const where: Record<string, unknown> = { category: 'declarations' };
    if (financialYear) where.financialYear = financialYear;
    if (status) where.status = status;
    return this.repo.find({ where, order: { updatedAt: 'DESC' } });
  }

  private async get(id: string): Promise<PayrollTaxRecord> {
    const d = await this.repo.findOne({ where: { id } });
    if (!d || d.category !== 'declarations') throw new NotFoundException('Declaration not found');
    return d;
  }

  /** Create or update the employee's draft (or rejected) declaration for the year. */
  async save(body: {
    employeeId: string;
    financialYear: string;
    regime: string;
    declared: Record<string, number>;
    rentPaid?: number;
    landlordPan?: string;
  }): Promise<PayrollTaxRecord> {
    if (!/^\d{4}-\d{2}$/.test(body.financialYear))
      throw new BadRequestException('Financial year looks like 2026-27');
    const unknown = Object.keys(body.declared ?? {}).filter((k) => !SECTIONS.includes(k));
    if (unknown.length) throw new BadRequestException(`Unknown section(s): ${unknown.join(', ')}`);
    const declared: Record<string, number> = {};
    for (const s of SECTIONS) {
      const v = Number(body.declared?.[s] ?? 0);
      if (!(v >= 0)) throw new BadRequestException(`${s} must be zero or more`);
      if (v) declared[s] = round2(v);
    }
    if (declared.HRA && !(body.rentPaid && body.rentPaid > 0))
      throw new BadRequestException('HRA needs the annual rent paid');
    if (declared.HRA && (body.rentPaid ?? 0) > 100000 && !body.landlordPan?.trim()) {
      throw new BadRequestException("Rent above 1,00,000 a year needs the landlord's PAN");
    }
    const m = this.repo.manager;
    const e = await m.getRepository(Employee).findOne({ where: { id: body.employeeId } });
    if (!e) throw new NotFoundException('Employee not found');
    let d = await this.repo.findOne({
      where: { category: 'declarations', employeeId: e.id, financialYear: body.financialYear },
    });
    if (d && !['draft', 'rejected'].includes(d.status)) {
      throw new BadRequestException(
        `The ${body.financialYear} declaration is ${d.status}; it can no longer be edited`,
      );
    }
    const dept = e.departmentId
      ? await m.getRepository(Department).findOne({ where: { id: e.departmentId } })
      : null;
    if (!d) {
      d = this.repo.create({
        companyId: e.companyId ?? companyOr(undefined, 'company-1'),
        category: 'declarations',
        employeeId: e.id,
        financialYear: body.financialYear,
      } as Partial<PayrollTaxRecord>);
    }
    d.employeeName = e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim();
    d.employeeCode = e.employeeCode;
    d.department = (dept?.name ?? null) as string;
    d.status = 'draft';
    d.amount = cappedTotal(declared);
    d.details = {
      ...((d.details as Record<string, unknown>) ?? {}),
      regime: body.regime,
      declared,
      rentPaid: body.rentPaid ?? null,
      landlordPan: body.landlordPan?.trim().toUpperCase() || null,
      proofs: (d.details as any)?.proofs ?? [],
      updatedBy: actor(),
    };
    return this.repo.save(d);
  }

  async addProof(
    id: string,
    body: { section: string; reference: string; amount: number },
  ): Promise<PayrollTaxRecord> {
    const d = await this.get(id);
    if (!['draft', 'rejected', 'submitted'].includes(d.status))
      throw new BadRequestException(`Declaration is ${d.status}`);
    const det = (d.details ?? {}) as any;
    if (!(Number(det.declared?.[body.section]) > 0))
      throw new BadRequestException(`Nothing is declared under ${body.section}`);
    det.proofs = [
      ...(det.proofs ?? []),
      {
        section: body.section,
        reference: body.reference.trim(),
        amount: round2(body.amount),
        at: new Date().toISOString(),
        by: actor(),
      },
    ];
    d.details = { ...det };
    return this.repo.save(d);
  }

  async submit(id: string): Promise<PayrollTaxRecord> {
    const d = await this.get(id);
    if (!['draft', 'rejected'].includes(d.status))
      throw new BadRequestException(`Declaration is ${d.status}`);
    const det = (d.details ?? {}) as any;
    if (det.regime === 'old' && !Object.keys(det.declared ?? {}).length)
      throw new BadRequestException('Declare at least one investment');
    d.status = 'submitted';
    d.details = {
      ...det,
      submittedBy: actor(),
      submittedAt: new Date().toISOString(),
      rejectReason: null,
    };
    return this.repo.save(d);
  }

  /** HR accepts an amount per section, never more than declared or the section cap, and never more than the proofs show. */
  async verify(
    id: string,
    body: { verified: Record<string, number>; note?: string },
  ): Promise<PayrollTaxRecord> {
    const d = await this.get(id);
    if (d.status !== 'submitted')
      throw new BadRequestException('Only a submitted declaration is verified');
    const det = (d.details ?? {}) as any;
    if (det.submittedBy === actor() && noSelf())
      throw new BadRequestException('You cannot verify your own declaration');
    const verified: Record<string, number> = {};
    for (const [s, raw] of Object.entries(body.verified ?? {})) {
      if (!SECTIONS.includes(s)) throw new BadRequestException(`Unknown section ${s}`);
      const v = round2(Number(raw) || 0);
      if (v < 0) throw new BadRequestException(`${s} must be zero or more`);
      const declared = Number(det.declared?.[s]) || 0;
      if (v > declared)
        throw new BadRequestException(`${s}: accepted ${v} is more than declared ${declared}`);
      const proved = (det.proofs ?? [])
        .filter((p: any) => p.section === s)
        .reduce((t: number, p: any) => t + Number(p.amount), 0);
      if (v > proved)
        throw new BadRequestException(
          `${s}: accepted ${v} is more than the proofs show (${proved})`,
        );
      if (v) verified[s] = v;
    }
    d.status = 'verified';
    d.amount = cappedTotal(verified);
    d.details = {
      ...det,
      verified,
      verifiedBy: actor(),
      verifiedAt: new Date().toISOString(),
      verifyNote: body.note?.trim() || null,
    };
    return this.repo.save(d);
  }

  async approve(id: string): Promise<PayrollTaxRecord> {
    const d = await this.get(id);
    if (d.status !== 'verified')
      throw new BadRequestException('Only a verified declaration is approved');
    const det = (d.details ?? {}) as any;
    if (det.verifiedBy === actor() && noSelf())
      throw new BadRequestException('Whoever verified the proofs cannot also approve');
    d.status = 'approved';
    d.details = { ...det, approvedBy: actor(), approvedAt: new Date().toISOString() };
    return this.repo.save(d);
  }

  async reject(id: string, reason: string): Promise<PayrollTaxRecord> {
    const d = await this.get(id);
    if (!['submitted', 'verified'].includes(d.status))
      throw new BadRequestException(`A ${d.status} declaration cannot be rejected`);
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    d.status = 'rejected';
    d.details = {
      ...((d.details ?? {}) as any),
      rejectReason: reason.trim(),
      rejectedBy: actor(),
      verified: null,
    };
    return this.repo.save(d);
  }

  /**
   * Approved old-regime deductions per employee for a financial year, read
   * by the payroll run to compute TDS.
   */
  static async approvedDeductions(
    manager: EntityManager,
    financialYear: string,
  ): Promise<Map<string, number>> {
    const rows = await manager.find(PayrollTaxRecord, {
      where: { category: 'declarations', financialYear, status: 'approved' },
    });
    const out = new Map<string, number>();
    for (const r of rows) {
      const det = (r.details ?? {}) as any;
      // Only a declaration that went through verification and a separate approval counts.
      if (det.regime !== 'old' || !r.employeeId || !det.verifiedBy || !det.approvedBy) continue;
      if (det.verifiedBy === det.approvedBy && noSelf()) continue;
      out.set(r.employeeId, cappedTotal(det.verified ?? {}));
    }
    return out;
  }
}
