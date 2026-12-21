import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CardReconciliation } from '../entities/card-reconciliation.entity';
import { CardTransaction } from '../entities/card-transaction.entity';
import { CorporateCard } from '../entities/corporate-card.entity';
import { ReconcileDto } from './card-controls.dto';

const actor = () => TenantContext.current()?.username ?? 'system';
const norm = (s?: string | null) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Spends at or above this need a receipt before they are approved. */
export const RECEIPT_REQUIRED_FROM = 2000;
/**
 * Statuses awaiting a decision. 'captured', 'unmatched' and 'disputed' are
 * written by the travel-card transactions page (/hr/travel/cards/transactions).
 */
const OPEN = ['pending', 'under_review', 'flagged', 'captured', 'unmatched', 'disputed'];
/** Accepted business spends ('linked' = matched to an expense claim on the travel page). */
const ACCEPTED = ['approved', 'linked'];
/** Spends recovered from the cardholder ('personal' = marked personal on the travel page). */
const RECOVERABLE = ['rejected', 'personal'];

/**
 * Corporate card controls: block (with a reason) / unblock a card; approve,
 * reject (personal or unauthorised spend, recovered from the cardholder) or
 * send a transaction for review; attach receipts; and reconcile a card's
 * monthly statement against its recorded transactions.
 */
@Injectable()
export class CardControlsService {
  constructor(
    @InjectRepository(CorporateCard) private readonly cards: Repository<CorporateCard>,
    @InjectRepository(CardTransaction) private readonly txns: Repository<CardTransaction>,
    @InjectRepository(CardReconciliation) private readonly recs: Repository<CardReconciliation>,
  ) {}

  private async card(id: string) {
    const c = await this.cards.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Card not found');
    return c;
  }

  private async txn(id: string) {
    const t = await this.txns.findOne({ where: { id } });
    if (!t) throw new NotFoundException('Transaction not found');
    return t;
  }

  private async move<T extends { id: string }>(
    repo: Repository<T>,
    entity: any,
    id: string,
    from: string[],
    patch: Partial<T>,
    what: string,
  ) {
    const res = await repo
      .createQueryBuilder()
      .update(entity)
      .set(patch as any)
      .where('id = :id', { id })
      .andWhere('LOWER(status) IN (:...from)', { from })
      .execute();
    if (!res.affected)
      throw new ConflictException(`The ${what} changed in the meantime; reload it`);
  }

  // ------------------------------------------------------------------ cards

  async block(id: string, reason: string): Promise<CorporateCard> {
    const c = await this.card(id);
    if (norm(c.status) === 'blocked') throw new BadRequestException('The card is already blocked');
    if (['cancelled', 'expired'].includes(norm(c.status)))
      throw new BadRequestException(`The card is ${c.status}`);
    if (!reason?.trim()) throw new BadRequestException('Say why the card is blocked');
    await this.move(
      this.cards,
      CorporateCard,
      id,
      [norm(c.status)],
      {
        status: 'blocked',
        blockedReason: reason.trim(),
        blockedAt: new Date(),
        blockedBy: actor(),
      } as any,
      'card',
    );
    return this.card(id);
  }

  async unblock(id: string): Promise<CorporateCard> {
    const c = await this.card(id);
    if (norm(c.status) !== 'blocked')
      throw new BadRequestException('Only a blocked card can be unblocked');
    if (c.expiryDate && String(c.expiryDate).slice(0, 10) < new Date().toISOString().slice(0, 10))
      throw new BadRequestException('The card has expired; issue a new one');
    await this.move(
      this.cards,
      CorporateCard,
      id,
      ['blocked'],
      { status: 'active', blockedReason: null, blockedAt: null, blockedBy: null } as any,
      'card',
    );
    return this.card(id);
  }

  // ----------------------------------------------------------- transactions

  async approve(id: string, note?: string): Promise<CardTransaction> {
    const t = await this.txn(id);
    if (!OPEN.includes(norm(t.status)))
      throw new BadRequestException(`The transaction is ${t.status}`);
    if (Number(t.amount ?? 0) >= RECEIPT_REQUIRED_FROM && !t.receiptUploaded) {
      throw new BadRequestException(
        `Attach the receipt first: spends of ${RECEIPT_REQUIRED_FROM} or more need one`,
      );
    }
    await this.move(
      this.txns,
      CardTransaction,
      id,
      OPEN,
      {
        status: 'approved',
        decidedBy: actor(),
        decidedAt: new Date(),
        notes: note?.trim() || t.notes,
      } as any,
      'transaction',
    );
    return this.txn(id);
  }

  async reject(id: string, reason: string): Promise<CardTransaction> {
    const t = await this.txn(id);
    if (!OPEN.includes(norm(t.status)))
      throw new BadRequestException(`The transaction is ${t.status}`);
    if (!reason?.trim()) throw new BadRequestException('Say why the spend is rejected');
    await this.move(
      this.txns,
      CardTransaction,
      id,
      OPEN,
      {
        status: 'rejected',
        decidedBy: actor(),
        decidedAt: new Date(),
        notes: reason.trim(),
      } as any,
      'transaction',
    );
    return this.txn(id);
  }

  async review(id: string, note?: string): Promise<CardTransaction> {
    const t = await this.txn(id);
    if (norm(t.status) !== 'pending' && norm(t.status) !== 'flagged')
      throw new BadRequestException(`The transaction is ${t.status}`);
    if (!note?.trim()) throw new BadRequestException('Say what needs checking');
    await this.move(
      this.txns,
      CardTransaction,
      id,
      ['pending', 'flagged'],
      { status: 'under_review', notes: note.trim() } as any,
      'transaction',
    );
    return this.txn(id);
  }

  async attachReceipt(id: string, receiptUrl: string, fileName?: string): Promise<CardTransaction> {
    const t = await this.txn(id);
    if (RECOVERABLE.includes(norm(t.status)))
      throw new BadRequestException(`The spend is ${t.status}`);
    // Only the receipt fields, and only while the spend is not rejected: saving
    // the loaded entity would write back a stale status / decision.
    const patch: Partial<CardTransaction> = { receiptUploaded: true, receiptUrl };
    if (fileName)
      patch.notes = t.notes ? `${t.notes} · receipt ${fileName}` : `Receipt ${fileName}`;
    const res = await this.txns
      .createQueryBuilder()
      .update(CardTransaction)
      .set(patch as any)
      .where('id = :id', { id })
      .andWhere('LOWER(status) NOT IN (:...done)', { done: RECOVERABLE })
      .execute();
    if (!res.affected)
      throw new ConflictException('The transaction changed in the meantime; reload it');
    return this.txn(id);
  }

  // --------------------------------------------------------- reconciliation

  async reconcile(dto: ReconcileDto): Promise<CardReconciliation> {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new BadRequestException('No company selected');
    const card = await this.cards.findOne({ where: { cardNumber: dto.cardNumber } });
    if (!card) throw new NotFoundException(`No card ${dto.cardNumber}`);
    const rows = await this.txns.find({
      where: { cardNumber: dto.cardNumber, transactionDate: Like(`${dto.period}%`) },
    });
    const sum = (list: CardTransaction[]) =>
      round2(list.reduce((s, t) => s + Number(t.amount ?? 0), 0));
    const approved = rows.filter((t) => ACCEPTED.includes(norm(t.status)));
    const rejected = rows.filter((t) => RECOVERABLE.includes(norm(t.status)));
    // Anything not yet accepted or recoverable (including unknown statuses) is still open.
    const open = rows.filter(
      (t) => !ACCEPTED.includes(norm(t.status)) && !RECOVERABLE.includes(norm(t.status)),
    );
    const disputed = rows.filter((t) => norm(t.status) === 'disputed');
    const missingReceipt = rows.filter(
      (t) =>
        !RECOVERABLE.includes(norm(t.status)) &&
        Number(t.amount ?? 0) >= RECEIPT_REQUIRED_FROM &&
        !t.receiptUploaded,
    );
    const recorded = sum(rows);
    const difference = round2(Number(dto.statementAmount) - recorded);
    // Rejected spends are not discrepancies: they are recovered from the cardholder (recoverableAmount).
    const discrepancies = missingReceipt.length + disputed.length + (difference !== 0 ? 1 : 0);
    const status = discrepancies > 0 ? 'issues' : open.length > 0 ? 'in_progress' : 'completed';

    let rec = await this.recs.findOne({
      where: { cardNumber: dto.cardNumber, period: dto.period },
    });
    if (rec && norm(rec.status) === 'completed')
      throw new BadRequestException(
        `${dto.period} for card ${dto.cardNumber} is already reconciled`,
      );
    if (!rec) {
      rec = this.recs.create({
        companyId,
        reconciliationNumber: await nextDocumentNumber(this.recs, 'reconciliationNumber', {
          prefix: `CREC-${dto.period.replace('-', '')}-`,
          width: 4,
        }),
        cardNumber: dto.cardNumber,
        period: dto.period,
      });
    }
    Object.assign(rec, {
      cardholderName: card.cardholderName ?? null,
      employeeCode: card.employeeCode ?? null,
      department: card.department ?? null,
      statementAmount: dto.statementAmount,
      recordedAmount: recorded,
      difference,
      transactions: rows.length,
      reconciled: approved.length,
      pending: open.length,
      discrepancies,
      recoverableAmount: sum(rejected),
      status,
      notes: dto.notes?.trim() || rec.notes || null,
      reconciledBy: status === 'completed' ? actor() : null,
      reconciledAt: status === 'completed' ? new Date() : null,
    });
    return this.recs.save(rec);
  }

  /** Re-run a reconciliation after transactions were approved, receipts attached or the statement corrected. */
  async refresh(id: string, statementAmount?: number): Promise<CardReconciliation> {
    const rec = await this.recs.findOne({ where: { id } });
    if (!rec) throw new NotFoundException('Reconciliation not found');
    return this.reconcile({
      cardNumber: rec.cardNumber,
      period: rec.period,
      statementAmount: statementAmount ?? Number(rec.statementAmount),
      notes: rec.notes ?? undefined,
    });
  }

  list(): Promise<CardReconciliation[]> {
    return this.recs.find({ order: { period: 'DESC', cardNumber: 'ASC' } });
  }
}
