import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { In, Repository } from 'typeorm';
import { Invoice, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import { runAsCompany } from '../../../common/tenancy';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';
import { announceEvent } from '../../../common/events/announce';
import { WorkflowEventType } from '../../workflow/events/event-types';

/** Owed statuses that turn Overdue once the due date has passed. */
export const BECOMES_OVERDUE = [
  InvoiceStatus.APPROVED,
  InvoiceStatus.SENT,
  InvoiceStatus.PARTIALLY_PAID,
];
/** Documents that are owed to or by the company (not credit notes or proformas). */
const OWED_TYPES = [
  InvoiceType.SALES_INVOICE,
  InvoiceType.DEBIT_NOTE,
  InvoiceType.PURCHASE_INVOICE,
];

const day = (d: Date | string) =>
  typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);

/** Whole days between the due date and today (both calendar days). */
export function daysOverdue(due: Date | string, today: Date | string): number {
  return Math.max(0, Math.round((Date.parse(day(today)) - Date.parse(day(due))) / 86_400_000));
}

/** What a payment.overdue event says about an invoice. */
export function overduePayload(inv: Invoice, today: Date | string): Record<string, unknown> {
  const sales = inv.invoiceType !== InvoiceType.PURCHASE_INVOICE;
  return {
    invoiceId: inv.id,
    invoiceNumber: inv.invoiceNumber,
    invoiceType: inv.invoiceType,
    partyName: inv.partyName,
    ...(sales ? { customerId: inv.partyId } : { vendorId: inv.partyId }),
    orderId: sales ? (inv.referenceId ?? undefined) : undefined,
    totalAmount: Number(inv.totalAmount) || 0,
    paidAmount: Number(inv.paidAmount) || 0,
    balanceAmount: Number(inv.balanceAmount) || 0,
    dueDate: day(inv.dueDate),
    daysOverdue: daysOverdue(inv.dueDate, today),
    status: InvoiceStatus.OVERDUE,
    type: sales ? 'sales' : 'purchase',
  };
}

/**
 * Moves posted invoices that are still owed past their due date to Overdue
 * and raises payment.overdue for each, once per move. Before this, invoices
 * only became Overdue when a payment was reversed, so the status filters,
 * the credit control screen and notification rules on payment.overdue never
 * saw them. A later part payment sets the invoice back to Partially Paid; if
 * it is still past due the next sweep moves it and announces it again.
 */
@Injectable()
export class InvoiceOverdueService {
  private readonly logger = new Logger(InvoiceOverdueService.name);

  constructor(
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  @RunOncePerSchedule('finance.markOverdueInvoices')
  async sweep(): Promise<number> {
    const rows: Array<{ companyId: string }> = await this.invoices
      .createQueryBuilder('i')
      .select('DISTINCT i.companyId', 'companyId')
      .where('i.companyId IS NOT NULL')
      .andWhere('i.isPosted = true')
      .andWhere('i.balanceAmount > 0')
      .andWhere('i.dueDate < :today', { today: day(new Date()) })
      .andWhere('i.status IN (:...open)', { open: BECOMES_OVERDUE })
      .andWhere('i.invoiceType IN (:...types)', { types: OWED_TYPES })
      .getRawMany();
    let moved = 0;
    for (const { companyId } of rows) {
      try {
        moved += await runAsCompany(companyId, 'invoice-overdue-sweep', () => this.markOverdue());
      } catch (error) {
        this.logger.error(
          `Overdue sweep failed for company ${companyId}: ${(error as Error)?.message}`,
        );
      }
    }
    if (moved) this.logger.log(`Marked ${moved} invoice(s) overdue`);
    return moved;
  }

  /** The signed-in company's share: move due invoices and announce each one moved. */
  async markOverdue(today: Date = new Date()): Promise<number> {
    const due = await this.invoices
      .createQueryBuilder('i')
      .where('i.isPosted = true')
      .andWhere('i.balanceAmount > 0')
      .andWhere('i.dueDate < :today', { today: day(today) })
      .andWhere('i.status IN (:...open)', { open: BECOMES_OVERDUE })
      .andWhere('i.invoiceType IN (:...types)', { types: OWED_TYPES })
      .orderBy('i.dueDate', 'ASC')
      .take(1000)
      .getMany();
    let moved = 0;
    for (const inv of due) {
      // Conditional on the status read: a payment posted meanwhile wins.
      const res = await this.invoices.update(
        { id: inv.id, status: In(BECOMES_OVERDUE) },
        { status: InvoiceStatus.OVERDUE },
      );
      if (!res.affected) continue;
      moved++;
      announceEvent(
        this.events,
        WorkflowEventType.PAYMENT_OVERDUE,
        overduePayload(inv, today),
        inv.companyId,
      );
    }
    return moved;
  }
}
