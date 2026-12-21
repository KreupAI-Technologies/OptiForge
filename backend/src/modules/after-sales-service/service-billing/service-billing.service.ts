import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import { Invoice, InvoiceStatus, InvoiceType } from '../../finance/entities/invoice.entity';
import { InvoiceService } from '../../finance/services/invoice.service';
import { actor, money, pushEvent } from '../common/after-sales-util';
import {
  ContractInvoiceDto,
  CreateServiceInvoiceDto,
  InvoiceLineDto,
  InvoicePricingDto,
  LegacyPaymentDto,
  UpdateServiceInvoiceDto,
} from '../dto/service-billing.dto';
import { FieldServiceJobRecord } from '../entities/field-service-job.entity';
import { ServiceContractRecord } from '../entities/service-contract-record.entity';
import { contractCovers } from '../service-contracts/service-contracts.service';
import {
  ServiceInvoiceLine,
  ServiceInvoiceRecord,
} from '../entities/service-invoice-record.entity';

const PERIODS: Record<string, number> = { monthly: 1, quarterly: 3, half_yearly: 6, annual: 12 };
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Next contract instalment (tax included): the whole value up front, else one billing period's share. */
export function contractInstalment(
  c: Pick<
    ServiceContractRecord,
    'billingFrequency' | 'durationMonths' | 'totalAmount' | 'amountBilled'
  >,
) {
  const total = Number(c.totalAmount);
  const unbilled = Math.max(0, round2(total - Number(c.amountBilled ?? 0)));
  const months = PERIODS[c.billingFrequency ?? 'upfront'];
  const share = months ? round2(total / Math.max(1, Math.ceil(c.durationMonths / months))) : total;
  return Math.min(share, unbilled);
}

/**
 * The Finance sales-invoice lines and header adjustments for a service
 * invoice, reconciled to it to the paisa: per-line discount and tax rounding
 * differences go on the last line, so the lines carry exactly the invoice's
 * discount and GST; the GST breakup names CGST + SGST (same state) or IGST
 * (inter-state) as priced; the round-off to the rupee goes on as other
 * charges (rounded up) or a header discount (rounded down). Finance's total
 * is then the service invoice's grand total.
 */
export function financeHandoff(
  inv: Pick<
    ServiceInvoiceRecord,
    | 'items'
    | 'discountPercent'
    | 'discountAmount'
    | 'taxRate'
    | 'taxableAmount'
    | 'totalTax'
    | 'cgst'
    | 'sgst'
    | 'igst'
    | 'roundOff'
  >,
) {
  const disc = Number(inv.discountPercent ?? 0);
  const rate = Number(inv.taxRate);
  const lines = inv.items.map((l, i) => {
    const gross = round2(l.quantity * l.unitPrice);
    const discount = round2((gross * disc) / 100);
    return {
      lineNumber: i + 1,
      productName: l.description.slice(0, 200),
      productCode: l.partNumber,
      description: `${l.kind}`,
      quantity: l.quantity,
      unit: l.kind === 'labor' ? 'Hrs' : 'Nos',
      unitPrice: l.unitPrice,
      discountPercentage: disc,
      discountAmount: discount,
      taxRate: rate,
      taxAmount: round2(((gross - discount) * rate) / 100),
    };
  });
  const last = lines[lines.length - 1];
  if (last) {
    last.discountAmount = round2(
      last.discountAmount +
        Number(inv.discountAmount ?? 0) -
        lines.reduce((s, l) => s + l.discountAmount, 0),
    );
    last.taxAmount = round2(
      last.taxAmount + Number(inv.totalTax ?? 0) - lines.reduce((s, l) => s + l.taxAmount, 0),
    );
  }
  const taxable = Number(inv.taxableAmount ?? 0);
  const taxBreakup = (
    Number(inv.igst ?? 0) > 0
      ? [{ taxName: 'IGST', taxRate: rate, taxableAmount: taxable, taxAmount: Number(inv.igst) }]
      : [
          {
            taxName: 'CGST',
            taxRate: rate / 2,
            taxableAmount: taxable,
            taxAmount: Number(inv.cgst ?? 0),
          },
          {
            taxName: 'SGST',
            taxRate: rate / 2,
            taxableAmount: taxable,
            taxAmount: Number(inv.sgst ?? 0),
          },
        ]
  ).filter((t) => t.taxAmount !== 0);
  const roundOff = Number(inv.roundOff ?? 0);
  return {
    lines,
    taxBreakup,
    otherCharges: roundOff > 0 ? round2(roundOff) : 0,
    discountAmount: roundOff < 0 ? round2(-roundOff) : 0,
  };
}

/**
 * Service billing (service_invoices): invoices drafted from completed field
 * visits, contract instalments or by hand, priced with discount and GST, then
 * posted to Finance as a draft sales invoice through Finance's InvoiceService.
 * Payment status is read back from Finance; Finance owns the invoice from
 * then on.
 */
@Injectable()
export class ServiceBillingService {
  constructor(
    @InjectRepository(ServiceInvoiceRecord) private readonly repo: Repository<ServiceInvoiceRecord>,
    @InjectRepository(FieldServiceJobRecord)
    private readonly jobs: Repository<FieldServiceJobRecord>,
    @InjectRepository(ServiceContractRecord)
    private readonly contracts: Repository<ServiceContractRecord>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    @Optional() @Inject(forwardRef(() => InvoiceService)) private readonly finance?: InvoiceService,
  ) {}

  // ─── What is waiting to be billed ──────────────────────────────────────────

  async pending() {
    const jobs = await this.jobs.find({
      where: { status: 'completed', billingStatus: 'to_invoice', isActive: true },
      order: { actualEndTime: 'ASC' },
    });
    const contracts = (
      await this.contracts.find({ where: { status: In(['active', 'suspended']), isActive: true } })
    )
      .map((c) => ({
        contract: c,
        next: contractInstalment(c),
        unbilled: round2(Number(c.totalAmount) - Number(c.amountBilled ?? 0)),
      }))
      .filter((x) => x.next > 0);
    return {
      fieldJobs: jobs.map((j) => ({
        id: j.id,
        jobNumber: j.jobNumber,
        customerId: j.customerId,
        customerName: j.customerName,
        completedAt: j.actualEndTime,
        technicianName: j.technicianName,
        workPerformed: j.workPerformed,
        totalCost: Number(j.totalCost ?? 0),
      })),
      contracts: contracts.map((x) => ({
        id: x.contract.id,
        contractNumber: x.contract.contractNumber,
        customerId: x.contract.customerId,
        customerName: x.contract.customerName,
        billingFrequency: x.contract.billingFrequency,
        totalAmount: Number(x.contract.totalAmount),
        amountBilled: Number(x.contract.amountBilled ?? 0),
        unbilled: x.unbilled,
        nextInstalment: x.next,
      })),
      totals: {
        jobs: jobs.length,
        jobValue: money(jobs.reduce((s, j) => s + Number(j.totalCost ?? 0), 0)),
        contracts: contracts.length,
        contractValue: money(contracts.reduce((s, x) => s + x.next, 0)),
      },
    };
  }

  // ─── Drafting ──────────────────────────────────────────────────────────────

  async create(dto: CreateServiceInvoiceDto) {
    const inv = this.repo.create({
      invoiceType: dto.invoiceType ?? 'service',
      serviceRequestId: dto.serviceRequestId ?? null,
    });
    await this.setCustomer(inv, dto.customerId, dto.customerName);
    inv.customerGst = dto.customerGst ?? null;
    inv.billingAddress = dto.billingAddress ?? inv.billingAddress ?? null;
    return this.saveNew(
      inv,
      dto.items.map((l) => this.line(l)),
      dto,
      'drafted',
    );
  }

  /** Invoice a completed, billable field visit: labour, parts, travel and other charges from the job. */
  async createFromFieldJob(jobId: string, dto: InvoicePricingDto) {
    const j = await this.jobs.findOne({ where: { id: jobId, isActive: true } });
    if (!j) throw new NotFoundException('Field job not found');
    if (j.status !== 'completed')
      throw new BadRequestException(`${j.jobNumber} is not completed yet`);
    if (!j.isBillable)
      throw new BadRequestException(`${j.jobNumber} is not billable (warranty or contract)`);
    if (j.billingStatus !== 'to_invoice')
      throw new BadRequestException(`${j.jobNumber} is already invoiced`);
    const lines: ServiceInvoiceLine[] = [];
    const hours = Number(j.laborHours ?? 0);
    // Labour or parts covered by the visit's contract are not billed.
    const contract = j.contractId
      ? await this.contracts.findOne({ where: { id: j.contractId } })
      : null;
    const covers = contract
      ? contractCovers(contract.coverageType)
      : { labor: false, parts: false };
    const laborCost = covers.labor ? 0 : Number(j.laborCost ?? 0);
    if (laborCost > 0) {
      lines.push({
        kind: 'labor',
        description: `Labour ${hours} h (${j.jobNumber})`,
        quantity: hours || 1,
        unitPrice: round2(laborCost / (hours || 1)),
        amount: laborCost,
      });
    }
    for (const p of covers.parts ? [] : (j.partsUsed ?? [])) {
      lines.push({
        kind: 'parts',
        description: p.description,
        partNumber: p.partNumber,
        quantity: p.quantity,
        unitPrice: p.unitPrice,
        amount: round2(p.quantity * p.unitPrice),
      });
    }
    if (Number(j.travelCost ?? 0) > 0)
      lines.push(
        this.line({
          kind: 'travel',
          description: 'Travel',
          quantity: 1,
          unitPrice: Number(j.travelCost),
        }),
      );
    if (Number(j.otherCharges ?? 0) > 0)
      lines.push(
        this.line({
          kind: 'other',
          description: 'Other charges',
          quantity: 1,
          unitPrice: Number(j.otherCharges),
        }),
      );
    if (!lines.length) throw new BadRequestException(`${j.jobNumber} has nothing to bill`);
    const inv = this.repo.create({
      invoiceType: 'field_service',
      fieldJobId: j.id,
      serviceRequestId: j.serviceRequestId,
      contractId: j.contractId,
    });
    await this.setCustomer(inv, j.customerId ?? undefined, j.customerName);
    inv.billingAddress = inv.billingAddress ?? j.serviceAddress;
    const saved = await this.saveNew(inv, lines, dto, 'drafted', `From field visit ${j.jobNumber}`);
    j.billingStatus = 'invoiced';
    j.invoiceId = saved.id;
    await this.jobs.save(j);
    return saved;
  }

  /** Invoice the next contract instalment (or a given amount, tax included), never more than is unbilled. */
  async createFromContract(contractId: string, dto: ContractInvoiceDto) {
    const c = await this.contracts.findOne({ where: { id: contractId, isActive: true } });
    if (!c) throw new NotFoundException('Contract not found');
    if (!['active', 'suspended'].includes(c.status))
      throw new BadRequestException(`A ${c.status} contract cannot be billed`);
    const unbilled = round2(Number(c.totalAmount) - Number(c.amountBilled ?? 0));
    const amount = dto.amount ?? contractInstalment(c);
    if (amount <= 0) throw new BadRequestException(`${c.contractNumber} is fully billed`);
    if (amount > unbilled + 0.001)
      throw new BadRequestException(`Only ${money(unbilled)} of ${c.contractNumber} is unbilled`);
    const rate =
      Number(c.contractValue) > 0
        ? round2((Number(c.taxAmount ?? 0) / Number(c.contractValue)) * 100)
        : 0;
    const preTax = round2(amount / (1 + rate / 100));
    const inv = this.repo.create({ invoiceType: 'contract', contractId: c.id });
    await this.setCustomer(inv, c.customerId ?? undefined, c.customerName);
    inv.billingAddress = c.billingAddress ?? inv.billingAddress;
    inv.paymentTerms = dto.paymentTerms ?? c.paymentTerms;
    const saved = await this.saveNew(
      inv,
      [
        this.line({
          kind: 'contract',
          description: `${c.contractNumber} ${c.contractType.toUpperCase()} (${(c.billingFrequency ?? 'upfront').replace('_', ' ')})`,
          quantity: 1,
          unitPrice: preTax,
        }),
      ],
      { ...dto, taxRate: dto.taxRate ?? rate, discountPercent: 0 },
      'drafted',
      `Instalment of ${c.contractNumber}`,
    );
    c.amountBilled = money(Number(c.amountBilled ?? 0) + Number(saved.grandTotal));
    pushEvent(c, 'billed', `${saved.invoiceNumber}: ${saved.grandTotal}`);
    await this.contracts.save(c);
    return saved;
  }

  async update(id: string, dto: UpdateServiceInvoiceDto) {
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(ServiceInvoiceRecord);
      const inv = await repo.findOne({
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!inv) throw new NotFoundException(`Service invoice ${id} not found`);
      if (inv.status !== 'draft') throw new BadRequestException('Only a draft can be changed');
      if (inv.invoiceType === 'contract' && dto.items && inv.items.length)
        throw new BadRequestException(
          'A contract instalment keeps its line; cancel and re-bill instead',
        );
      if (dto.customerGst !== undefined) inv.customerGst = dto.customerGst;
      if (dto.billingAddress !== undefined) inv.billingAddress = dto.billingAddress;
      const before = inv.grandTotal;
      this.price(inv, dto.items ? dto.items.map((l) => this.line(l)) : inv.items, {
        ...this.currentPricing(inv),
        ...dto,
      });
      // A contract instalment counted its grand total as billed on the contract: a GST or
      // discount change moves that figure with it, never past the contract value.
      const delta = round2(Number(inv.grandTotal) - Number(before));
      if (delta !== 0 && inv.invoiceType === 'contract' && inv.contractId) {
        const contracts = m.getRepository(ServiceContractRecord);
        const c = await contracts.findOne({
          where: { id: inv.contractId },
          lock: { mode: 'pessimistic_write' },
        });
        if (c) {
          const billed = round2(Number(c.amountBilled ?? 0) + delta);
          if (billed > Number(c.totalAmount) + 0.001) {
            throw new BadRequestException(
              `Only ${money(Number(c.totalAmount) - Number(c.amountBilled ?? 0))} more of ${c.contractNumber} is unbilled`,
            );
          }
          c.amountBilled = money(Math.max(0, billed));
          pushEvent(c, 'billing_repriced', `${inv.invoiceNumber}: ${before} -> ${inv.grandTotal}`);
          await contracts.save(c);
        }
      }
      pushEvent(
        inv,
        'updated',
        before !== inv.grandTotal ? `${before} -> ${inv.grandTotal}` : null,
      );
      return this.view(await repo.save(inv));
    });
  }

  // ─── Finance ───────────────────────────────────────────────────────────────

  /**
   * Raise the draft sales invoice in Finance; from then on Finance owns it.
   * The service invoice is locked for the handoff, so a double click or two
   * users post it once; a Finance invoice already raised for it (a retry after
   * a failed save) is linked rather than raised again.
   */
  async post(id: string) {
    if (!this.finance) throw new BadRequestException('Finance is not available');
    const finance = this.finance;
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(ServiceInvoiceRecord);
      const inv = await repo.findOne({
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!inv) throw new NotFoundException(`Service invoice ${id} not found`);
      if (inv.status !== 'draft') throw new BadRequestException(`Invoice is ${inv.status}`);
      if (!inv.customerId)
        throw new BadRequestException(
          'Link the invoice to a CRM customer before posting to Finance',
        );
      if (Number(inv.grandTotal) <= 0) throw new BadRequestException('Nothing to bill');
      if (!inv.items?.length)
        throw new BadRequestException(`${inv.invoiceNumber} has no lines; add them before posting`);
      const existing = await this.raisedInFinance(m, inv);
      const created: { id: string; invoiceNumber: string; status: string } =
        existing ??
        ((await finance.create({
          invoiceType: InvoiceType.SALES_INVOICE,
          invoiceDate: inv.invoiceDate.toISOString().slice(0, 10),
          dueDate: (inv.dueDate ?? inv.invoiceDate).toISOString().slice(0, 10),
          partyId: inv.customerId,
          partyName: inv.customerName,
          partyType: 'Customer',
          billingAddress: inv.billingAddress ?? undefined,
          referenceNumber: inv.invoiceNumber,
          referenceId: inv.id,
          paymentTerms: inv.paymentTerms ?? undefined,
          notes: `After-sales ${inv.invoiceType.replace('_', ' ')} invoice ${inv.invoiceNumber}`,
          ...financeHandoff(inv),
          createdBy: actor(),
        } as any)) as any);
      inv.financeInvoiceId = created.id;
      inv.financeInvoiceNumber = created.invoiceNumber;
      inv.financeStatus = created.status;
      inv.status = 'posted';
      inv.sentAt = new Date();
      pushEvent(inv, 'posted', `Finance draft ${created.invoiceNumber}`);
      return this.view(await repo.save(inv));
    });
  }

  /** A live Finance sales invoice already raised for this service invoice, if any. */
  private async raisedInFinance(m: EntityManager, inv: ServiceInvoiceRecord) {
    return m.getRepository(Invoice).findOne({
      where: {
        referenceId: inv.id,
        referenceNumber: inv.invoiceNumber,
        invoiceType: InvoiceType.SALES_INVOICE,
        status: Not(In([InvoiceStatus.CANCELLED, InvoiceStatus.VOID])),
      },
      select: ['id', 'invoiceNumber', 'status'],
    });
  }

  /**
   * Settle an invoice carried over from the old document store that was sent
   * and part-paid before Finance existed (no Finance invoice behind it): the
   * rest of its payments are recorded here.
   */
  async recordLegacyPayment(id: string, dto: LegacyPaymentDto) {
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(ServiceInvoiceRecord);
      const inv = await repo.findOne({
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!inv) throw new NotFoundException(`Service invoice ${id} not found`);
      if (inv.financeInvoiceId)
        throw new BadRequestException(`Payments for ${inv.invoiceNumber} are recorded in Finance`);
      if (!['posted', 'partially_paid'].includes(inv.status)) {
        throw new BadRequestException(
          `A ${inv.status.replace('_', ' ')} invoice takes no payment here`,
        );
      }
      const due = round2(Number(inv.grandTotal) - Number(inv.amountPaid ?? 0));
      if (dto.amount > due + 0.001)
        throw new BadRequestException(`Only ${money(due)} is due on ${inv.invoiceNumber}`);
      const paid = round2(Number(inv.amountPaid ?? 0) + dto.amount);
      inv.amountPaid = money(paid);
      inv.balanceDue = money(Math.max(0, Number(inv.grandTotal) - paid));
      const settled = Number(inv.balanceDue) <= 0;
      inv.paymentStatus = settled ? 'paid' : 'partial';
      inv.status = settled ? 'paid' : 'partially_paid';
      if (settled) inv.paidAt = new Date();
      pushEvent(
        inv,
        'payment_recorded',
        `${money(dto.amount)}${dto.reference ? ` (${dto.reference.trim()})` : ''}`,
      );
      return this.view(await repo.save(inv));
    });
  }

  /** Read payment status back from Finance for posted invoices (one, or all open ones). */
  async sync(id?: string) {
    if (!this.finance) return { updated: 0 };
    const rows = id
      ? [await this.load(id)]
      : await this.repo.find({
          where: { status: In(['posted', 'partially_paid']), isActive: true },
        });
    let updated = 0;
    let latest: ServiceInvoiceRecord | undefined = rows[0];
    for (const row of rows) {
      if (!row.financeInvoiceId) continue;
      let f: any;
      try {
        f = await this.finance.findOne(row.financeInvoiceId);
      } catch {
        continue;
      }
      // Apply under a row lock so a concurrent cancel/payment cannot interleave, and so releasing
      // the contract's billed amount (which locks the contract row) runs inside a transaction.
      const changed = await this.repo.manager.transaction(async (m) => {
        const repo = m.getRepository(ServiceInvoiceRecord);
        const inv = await repo.findOne({
          where: { id: row.id, isActive: true },
          lock: { mode: 'pessimistic_write' },
        });
        if (!inv) return false;
        if (id) latest = inv;
        if (inv.status === 'cancelled') return false;
        const paid = Number(f.paidAmount ?? 0);
        const next =
          f.status === InvoiceStatus.CANCELLED || f.status === InvoiceStatus.VOID
            ? 'cancelled'
            : f.status === InvoiceStatus.PAID
              ? 'paid'
              : paid > 0
                ? 'partially_paid'
                : 'posted';
        if (next === inv.status && f.status === inv.financeStatus && money(paid) === inv.amountPaid)
          return false;
        inv.financeStatus = f.status;
        inv.amountPaid = money(paid);
        inv.balanceDue = money(Math.max(0, Number(f.totalAmount ?? inv.grandTotal) - paid));
        inv.paymentStatus = next === 'paid' ? 'paid' : paid > 0 ? 'partial' : 'pending';
        if (next !== inv.status) {
          pushEvent(
            inv,
            next === 'cancelled' ? 'cancelled_in_finance' : next,
            `Finance: ${f.status}`,
          );
          if (next === 'paid') inv.paidAt = new Date();
          if (next === 'cancelled') await this.release(inv, m);
          inv.status = next;
        }
        const saved = await repo.save(inv);
        if (id) latest = saved;
        return true;
      });
      if (changed) updated++;
    }
    return id ? this.view(latest!) : { updated };
  }

  /** A draft, or a posted invoice whose Finance invoice is still a draft (cancelled there too). */
  async cancel(id: string, reason: string) {
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(ServiceInvoiceRecord);
      const inv = await repo.findOne({
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!inv) throw new NotFoundException(`Service invoice ${id} not found`);
      if (inv.status === 'posted' && inv.financeInvoiceId && this.finance) {
        const f: any = await this.finance.findOne(inv.financeInvoiceId);
        if (f.status !== InvoiceStatus.DRAFT) {
          throw new BadRequestException(
            `Finance invoice ${f.invoiceNumber} is ${f.status}; raise a credit note in Finance instead`,
          );
        }
        await this.finance.cancel(inv.financeInvoiceId);
        inv.financeStatus = InvoiceStatus.CANCELLED;
      } else if (inv.status !== 'draft') {
        throw new BadRequestException(
          `A ${inv.status.replace('_', ' ')} invoice cannot be cancelled here`,
        );
      }
      inv.status = 'cancelled';
      inv.cancellationReason = reason.trim();
      pushEvent(inv, 'cancelled', inv.cancellationReason);
      await this.release(inv, m);
      return this.view(await repo.save(inv));
    });
  }

  // ─── Reading ───────────────────────────────────────────────────────────────

  async findAll(
    f: { status?: string; invoiceType?: string; customerId?: string; search?: string } = {},
  ) {
    const qb = this.repo
      .createQueryBuilder('i')
      .where('i.isActive = true')
      .orderBy('i.invoiceDate', 'DESC');
    if (f.status) qb.andWhere('i.status IN (:...st)', { st: f.status.split(',') });
    if (f.invoiceType) qb.andWhere('i.invoiceType = :t', { t: f.invoiceType });
    if (f.customerId) qb.andWhere('i.customerId = :c', { c: f.customerId });
    if (f.search)
      qb.andWhere(
        '(i.invoiceNumber ILIKE :q OR i.customerName ILIKE :q OR i.financeInvoiceNumber ILIKE :q)',
        { q: `%${f.search}%` },
      );
    return (await qb.getMany()).map((i) => this.view(i));
  }

  async findOne(id: string) {
    return this.view(await this.load(id));
  }

  async statistics() {
    const all = await this.repo.find({ where: { isActive: true } });
    const live = all.filter((i) => i.status !== 'cancelled');
    const sum = (rows: ServiceInvoiceRecord[], k: keyof ServiceInvoiceRecord) =>
      money(rows.reduce((s, i) => s + Number(i[k] ?? 0), 0));
    const byType: Record<string, string> = {};
    for (const t of [...new Set(live.map((i) => i.invoiceType))])
      byType[t] = sum(
        live.filter((i) => i.invoiceType === t),
        'grandTotal',
      );
    const now = new Date();
    return {
      total: all.length,
      drafts: all.filter((i) => i.status === 'draft').length,
      posted: all.filter((i) => ['posted', 'partially_paid'].includes(i.status)).length,
      paid: all.filter((i) => i.status === 'paid').length,
      billed: sum(live, 'grandTotal'),
      collected: sum(live, 'amountPaid'),
      outstanding: sum(
        live.filter((i) => ['posted', 'partially_paid'].includes(i.status)),
        'balanceDue',
      ),
      overdue: live.filter(
        (i) => ['posted', 'partially_paid'].includes(i.status) && i.dueDate && i.dueDate < now,
      ).length,
      byType,
    };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private line(l: InvoiceLineDto): ServiceInvoiceLine {
    return {
      kind: l.kind,
      description: l.description.trim(),
      partNumber: l.partNumber,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      amount: round2(l.quantity * l.unitPrice),
    };
  }

  private currentPricing(inv: ServiceInvoiceRecord): InvoicePricingDto {
    return {
      taxRate: Number(inv.taxRate),
      supply: Number(inv.igst ?? 0) > 0 ? 'inter' : 'intra',
      discountPercent: Number(inv.discountPercent ?? 0),
      paymentTerms: inv.paymentTerms ?? undefined,
      remarks: inv.remarks ?? undefined,
    };
  }

  /** Totals: discount on the subtotal, GST on the taxable amount (CGST + SGST, or IGST), rounded to the rupee. */
  private price(inv: ServiceInvoiceRecord, items: ServiceInvoiceLine[], p: InvoicePricingDto) {
    const by = (k: ServiceInvoiceLine['kind']) =>
      round2(items.filter((l) => l.kind === k).reduce((s, l) => s + l.amount, 0));
    const subtotal = round2(items.reduce((s, l) => s + l.amount, 0));
    const disc = p.discountPercent ?? 0;
    const discount = round2((subtotal * disc) / 100);
    const taxable = round2(subtotal - discount);
    const rate = p.taxRate ?? 18;
    const tax = round2((taxable * rate) / 100);
    const total = round2(taxable + tax);
    const grand = Math.round(total);
    inv.items = items;
    inv.laborCharges = money(by('labor'));
    inv.partsCharges = money(by('parts'));
    inv.travelCharges = money(by('travel'));
    inv.otherCharges = money(by('other') + by('contract'));
    inv.subtotal = money(subtotal);
    inv.discountPercent = money(disc);
    inv.discountAmount = money(discount);
    inv.taxableAmount = money(taxable);
    inv.taxRate = money(rate);
    inv.igst = p.supply === 'inter' ? money(tax) : '0.00';
    inv.cgst = p.supply === 'inter' ? '0.00' : money(tax / 2);
    inv.sgst = p.supply === 'inter' ? '0.00' : money(tax - Number(inv.cgst));
    inv.totalTax = money(tax);
    inv.totalAmount = money(total);
    inv.roundOff = money(grand - total);
    inv.grandTotal = money(grand);
    inv.amountPaid = inv.amountPaid ?? '0.00';
    inv.balanceDue = money(grand - Number(inv.amountPaid));
    if (p.paymentTerms !== undefined) inv.paymentTerms = p.paymentTerms;
    if (p.remarks !== undefined) inv.remarks = p.remarks;
    if (p.dueDate) inv.dueDate = new Date(p.dueDate);
  }

  private async saveNew(
    inv: ServiceInvoiceRecord,
    items: ServiceInvoiceLine[],
    p: InvoicePricingDto,
    action: string,
    note?: string,
  ) {
    if (!items.length) throw new BadRequestException('Add at least one line');
    inv.invoiceDate = new Date();
    const days = Number(String(p.paymentTerms ?? inv.paymentTerms ?? '').match(/(\d+)/)?.[1] ?? 30);
    inv.dueDate = p.dueDate ? new Date(p.dueDate) : new Date(Date.now() + days * 86_400_000);
    inv.status = 'draft';
    inv.paymentStatus = 'pending';
    inv.createdBy = actor();
    inv.timeline = [];
    this.price(inv, items, p);
    const number = await nextDocumentNumber(this.repo, 'invoiceNumber', {
      prefix: `SVI-${new Date().getFullYear()}-`,
      width: 5,
    });
    inv.invoiceNumber = number;
    inv.invoiceCode = number;
    pushEvent(inv, action, note ?? `${inv.grandTotal}`);
    return this.view(await this.repo.save(inv));
  }

  /** A cancelled invoice gives its field visit or contract instalment back to be billed again. */
  private async release(inv: ServiceInvoiceRecord, m: EntityManager = this.repo.manager) {
    if (inv.fieldJobId) {
      const jobs = m.getRepository(FieldServiceJobRecord);
      const j = await jobs.findOne({ where: { id: inv.fieldJobId } });
      if (j && j.invoiceId === inv.id) {
        j.billingStatus = 'to_invoice';
        j.invoiceId = null;
        await jobs.save(j);
      }
    }
    if (inv.invoiceType === 'contract' && inv.contractId) {
      const contracts = m.getRepository(ServiceContractRecord);
      const c = await contracts.findOne({
        where: { id: inv.contractId },
        lock: { mode: 'pessimistic_write' },
      });
      if (c) {
        c.amountBilled = money(Math.max(0, Number(c.amountBilled ?? 0) - Number(inv.grandTotal)));
        pushEvent(c, 'billing_cancelled', inv.invoiceNumber);
        await contracts.save(c);
      }
    }
  }

  private async setCustomer(
    inv: ServiceInvoiceRecord,
    customerId?: string,
    customerName?: string | null,
  ) {
    if (customerId) {
      const c = await this.customers.findOne({ where: { id: customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      inv.customerId = c.id;
      inv.customerName = c.customerName;
      inv.billingAddress = inv.billingAddress ?? c.location ?? null;
      return;
    }
    if (!customerName?.trim())
      throw new BadRequestException('Pick the customer or enter their name');
    inv.customerId = null;
    inv.customerName = customerName.trim();
  }

  private async load(id: string) {
    const inv = await this.repo.findOne({ where: { id, isActive: true } });
    if (!inv) throw new NotFoundException(`Service invoice ${id} not found`);
    return inv;
  }

  view(i: ServiceInvoiceRecord) {
    return {
      ...i,
      isOverdue:
        ['posted', 'partially_paid'].includes(i.status) &&
        !!i.dueDate &&
        new Date(i.dueDate) < new Date(),
    };
  }
}
