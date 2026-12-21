import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CreditLimitRequest, CreditRequestStatus } from '../entities/credit-limit-request.entity';
import { FinanceCreditLimit } from '../entities/finance-extras.entity';
import { Invoice, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Final receivable documents that are still owed. */
const OPEN = [
  InvoiceStatus.APPROVED,
  InvoiceStatus.SENT,
  InvoiceStatus.PARTIALLY_PAID,
  InvoiceStatus.OVERDUE,
];
const RECEIVABLE = [InvoiceType.SALES_INVOICE, InvoiceType.DEBIT_NOTE];

export interface CreditExposure {
  customerId: string;
  /** Open receivables in base currency. */
  outstanding: number;
  overdue: number;
  openInvoices: number;
  oldestOverdueDays: number;
}

export interface CreditPosition extends FinanceCreditLimit {
  outstanding: number;
  overdue: number;
  openInvoices: number;
  oldestOverdueDays: number;
  available: number;
  utilizationPercent: number;
  /** good (< 90%), warning (90-100%), critical (over the limit), blocked (on hold). */
  position: 'good' | 'warning' | 'critical' | 'blocked';
  pendingRequest: CreditLimitRequest | null;
}

/**
 * Customer credit control (GAP-23): a limit per customer is checked against
 * the customer's open receivables, read from the posted invoices rather than
 * typed in. A sales invoice is not approved for a customer on hold or when it
 * would take them over their limit. Limit changes go through a request that
 * another user approves.
 */
@Injectable()
export class CreditControlService {
  constructor(private readonly dataSource: DataSource) {}

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  async exposure(
    customerIds: string[],
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Map<string, CreditExposure>> {
    const out = new Map<string, CreditExposure>();
    for (const id of customerIds) {
      out.set(id, {
        customerId: id,
        outstanding: 0,
        overdue: 0,
        openInvoices: 0,
        oldestOverdueDays: 0,
      });
    }
    if (customerIds.length === 0) return out;
    const invoices = await manager.find(Invoice, {
      where: { partyId: In(customerIds), invoiceType: In(RECEIVABLE), status: In(OPEN) },
    });
    const today = new Date().toISOString().slice(0, 10);
    for (const inv of invoices) {
      const e = out.get(inv.partyId)!;
      const balance = round2(Number(inv.balanceAmount) * Number(inv.exchangeRate || 1));
      if (balance <= 0) continue;
      e.outstanding = round2(e.outstanding + balance);
      e.openInvoices++;
      const due = inv.dueDate ? String(inv.dueDate).slice(0, 10) : today;
      if (due < today) {
        e.overdue = round2(e.overdue + balance);
        e.oldestOverdueDays = Math.max(
          e.oldestOverdueDays,
          Math.floor((+new Date(today) - +new Date(due)) / 86_400_000),
        );
      }
    }
    return out;
  }

  private position(
    limit: FinanceCreditLimit,
    e: CreditExposure,
    pending: CreditLimitRequest | null,
  ): CreditPosition {
    const creditLimit = round2(Number(limit.creditLimit));
    const utilizationPercent =
      creditLimit > 0
        ? Math.round((e.outstanding / creditLimit) * 100)
        : e.outstanding > 0
          ? 100
          : 0;
    const position: CreditPosition['position'] = limit.onHold
      ? 'blocked'
      : e.outstanding > creditLimit
        ? 'critical'
        : utilizationPercent >= 90
          ? 'warning'
          : 'good';
    return {
      ...limit,
      creditUsed: e.outstanding,
      outstanding: e.outstanding,
      overdue: e.overdue,
      openInvoices: e.openInvoices,
      oldestOverdueDays: e.oldestOverdueDays,
      available: round2(creditLimit - e.outstanding),
      utilizationPercent,
      position,
      pendingRequest: pending,
    };
  }

  /** Every customer with a credit limit, with live exposure. */
  async positions(): Promise<CreditPosition[]> {
    const limits = await this.dataSource
      .getRepository(FinanceCreditLimit)
      .find({ order: { customerName: 'ASC' } });
    const ex = await this.exposure(limits.map((l) => l.customerId).filter(Boolean));
    const pending = await this.dataSource.getRepository(CreditLimitRequest).find({
      where: { status: CreditRequestStatus.PENDING },
    });
    return limits.map((l) =>
      this.position(
        l,
        ex.get(l.customerId) ?? {
          customerId: l.customerId,
          outstanding: 0,
          overdue: 0,
          openInvoices: 0,
          oldestOverdueDays: 0,
        },
        pending.find((p) => p.creditLimitId === l.id) ?? null,
      ),
    );
  }

  async positionFor(creditLimitId: string): Promise<CreditPosition> {
    const limit = await this.limit(this.dataSource.manager, creditLimitId);
    const ex = await this.exposure(limit.customerId ? [limit.customerId] : []);
    const pending = await this.dataSource.getRepository(CreditLimitRequest).findOne({
      where: { creditLimitId, status: CreditRequestStatus.PENDING },
    });
    return this.position(
      limit,
      ex.get(limit.customerId) ?? {
        customerId: limit.customerId,
        outstanding: 0,
        overdue: 0,
        openInvoices: 0,
        oldestOverdueDays: 0,
      },
      pending,
    );
  }

  private async limit(
    manager: EntityManager,
    id: string,
    lock = false,
  ): Promise<FinanceCreditLimit> {
    const l = await manager.findOne(FinanceCreditLimit, {
      where: { id },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!l) throw new NotFoundException('Credit limit not found');
    return l;
  }

  /** Would `amount` more of receivables fit within the customer's limit? */
  async check(
    customerId: string,
    amount: number,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const limit = await manager.findOne(FinanceCreditLimit, { where: { customerId } });
    if (!limit) {
      return { hasLimit: false, allowed: true, reason: null as string | null };
    }
    const e = (await this.exposure([customerId], manager)).get(customerId)!;
    const after = round2(e.outstanding + round2(amount));
    const creditLimit = round2(Number(limit.creditLimit));
    let reason: string | null = null;
    if (limit.onHold) {
      reason = `${limit.customerName} is on credit hold`;
    } else if (after > creditLimit) {
      reason = `${limit.customerName} would owe ${after.toFixed(2)}, over the credit limit of ${creditLimit.toFixed(2)} (open receivables ${e.outstanding.toFixed(2)})`;
    }
    return {
      hasLimit: true,
      allowed: reason === null,
      reason,
      creditLimit,
      outstanding: e.outstanding,
      overdue: e.overdue,
      available: round2(creditLimit - e.outstanding),
      afterThis: after,
    };
  }

  /** Called when a sales invoice or debit note is approved, inside that transaction. */
  async assertInvoiceWithinLimit(manager: EntityManager, invoice: Invoice): Promise<void> {
    if (!RECEIVABLE.includes(invoice.invoiceType) || !invoice.partyId) return;
    const amount = round2(Number(invoice.totalAmount) * Number(invoice.exchangeRate || 1));
    const result = await this.check(invoice.partyId, amount, manager);
    if (!result.allowed) {
      throw new BadRequestException(
        `Credit check failed for ${invoice.invoiceNumber}: ${result.reason}`,
      );
    }
  }

  async hold(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Give a reason for the credit hold');
    await this.dataSource.transaction(async (manager) => {
      const l = await this.limit(manager, id, true);
      if (l.onHold) throw new BadRequestException(`${l.customerName} is already on hold`);
      await manager.update(
        FinanceCreditLimit,
        { id },
        {
          onHold: true,
          status: 'blocked',
          notes: [
            l.notes,
            `${new Date().toISOString().slice(0, 10)} hold by ${this.actor()}: ${reason.trim()}`,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      );
    });
    return this.positionFor(id);
  }

  async release(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Give a reason for releasing the hold');
    await this.dataSource.transaction(async (manager) => {
      const l = await this.limit(manager, id, true);
      if (!l.onHold) throw new BadRequestException(`${l.customerName} is not on hold`);
      await manager.update(
        FinanceCreditLimit,
        { id },
        {
          onHold: false,
          status: 'active',
          notes: [
            l.notes,
            `${new Date().toISOString().slice(0, 10)} released by ${this.actor()}: ${reason.trim()}`,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      );
    });
    return this.positionFor(id);
  }

  // ------------------------------------------------------------ limit change requests

  listRequests(status?: string) {
    return this.dataSource.getRepository(CreditLimitRequest).find({
      where: status ? { status: status as CreditRequestStatus } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async requestChange(
    creditLimitId: string,
    dto: { requestedLimit: number; justification: string; urgency?: string },
  ) {
    if (!(Number(dto.requestedLimit) >= 0))
      throw new BadRequestException('The requested limit must be zero or more');
    if (!dto.justification?.trim()) throw new BadRequestException('Give a justification');
    return this.dataSource.transaction(async (manager) => {
      const l = await this.limit(manager, creditLimitId, true);
      const pending = await manager.findOne(CreditLimitRequest, {
        where: { creditLimitId, status: CreditRequestStatus.PENDING },
      });
      if (pending) {
        throw new ConflictException(
          `Request ${pending.requestNumber} for ${l.customerName} is still pending`,
        );
      }
      if (round2(dto.requestedLimit) === round2(Number(l.creditLimit))) {
        throw new BadRequestException('The requested limit equals the current limit');
      }
      const requestNumber = await nextDocumentNumber(manager, CreditLimitRequest, 'requestNumber', {
        prefix: `CLR-${new Date().getFullYear()}-`,
        width: 5,
      });
      return manager.save(
        manager.create(CreditLimitRequest, {
          requestNumber,
          creditLimitId,
          customerId: l.customerId,
          customerName: l.customerName,
          currentLimit: Number(l.creditLimit),
          requestedLimit: round2(dto.requestedLimit),
          justification: dto.justification.trim(),
          urgency: dto.urgency ?? 'normal',
          status: CreditRequestStatus.PENDING,
          requestedBy: this.actor(),
        }),
      );
    });
  }

  async decide(
    requestId: string,
    dto: { approve: boolean; approvedLimit?: number; notes?: string; effectiveDate?: string },
  ) {
    return this.dataSource.transaction(async (manager) => {
      const req = await manager.findOne(CreditLimitRequest, {
        where: { id: requestId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!req) throw new NotFoundException('Credit limit request not found');
      if (req.status !== CreditRequestStatus.PENDING) {
        throw new BadRequestException(
          `Request ${req.requestNumber} is already ${req.status.toLowerCase()}`,
        );
      }
      assertNotOwnRecord({ requestedBy: req.requestedBy });
      if (!dto.approve && !dto.notes?.trim()) {
        throw new BadRequestException('Give a reason for rejecting the request');
      }
      const approvedLimit = dto.approve
        ? round2(dto.approvedLimit ?? Number(req.requestedLimit))
        : null;
      if (approvedLimit !== null && approvedLimit < 0)
        throw new BadRequestException('The approved limit must be zero or more');
      await manager.update(
        CreditLimitRequest,
        { id: requestId },
        {
          status: dto.approve ? CreditRequestStatus.APPROVED : CreditRequestStatus.REJECTED,
          decidedBy: this.actor(),
          decidedAt: new Date(),
          approvedLimit,
          effectiveDate: dto.effectiveDate ?? new Date().toISOString().slice(0, 10),
          decisionNotes: dto.notes?.trim() || null,
        },
      );
      if (approvedLimit !== null) {
        await manager.update(
          FinanceCreditLimit,
          { id: req.creditLimitId },
          {
            creditLimit: approvedLimit,
            reviewDate: (dto.effectiveDate ?? new Date().toISOString().slice(0, 10)) as any,
          },
        );
      }
      return manager.findOneOrFail(CreditLimitRequest, { where: { id: requestId } });
    });
  }

  async cancelRequest(requestId: string) {
    const repo = this.dataSource.getRepository(CreditLimitRequest);
    const req = await repo.findOne({ where: { id: requestId } });
    if (!req) throw new NotFoundException('Credit limit request not found');
    if (req.status !== CreditRequestStatus.PENDING) {
      throw new BadRequestException(
        `Request ${req.requestNumber} is already ${req.status.toLowerCase()}`,
      );
    }
    await repo.update(
      { id: requestId },
      { status: CreditRequestStatus.CANCELLED, decidedBy: this.actor(), decidedAt: new Date() },
    );
    return repo.findOneOrFail({ where: { id: requestId } });
  }
}
