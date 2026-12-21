import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Between, DataSource, EntityManager, In, LessThanOrEqual, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  ImportStatementDto,
  MatchDto,
  StartReconciliationDto,
  StatementAdjustmentDto,
} from '../dto/bank-reconciliation.dto';
import { AccountStatus, BankAccount } from '../entities/bank-account.entity';
import {
  BankReconciliation,
  BankStatement,
  ReconciliationMatch,
  ReconciliationStatus,
  TransactionStatus,
} from '../entities/bank-reconciliation.entity';
import { AccountType, ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { EntryStatus, GeneralLedger, TransactionType } from '../entities/general-ledger.entity';
import { Payment, PaymentStatus } from '../entities/payment.entity';
import { LedgerPostingService } from '../posting/ledger-posting.service';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const day = (d: Date | string | null | undefined) =>
  d ? String(d instanceof Date ? d.toISOString() : d).slice(0, 10) : '';
const daysApart = (a: string, b: string) => Math.abs(+new Date(a) - +new Date(b)) / 86_400_000;

/** Money into the account is positive, on both sides. */
const statementAmount = (s: BankStatement) =>
  round2(Number(s.creditAmount) - Number(s.debitAmount));
const ledgerAmount = (g: GeneralLedger) => round2(Number(g.debitAmount) - Number(g.creditAmount));

export interface ReconciliationSummary {
  /** Ledger balance of the bank's account at the statement end date. */
  bookBalance: number;
  /** Closing balance printed on the statement. */
  bankBalance: number;
  /** Opening balance plus the imported lines; must equal the printed closing balance. */
  statementComputedClosing: number;
  statementAddsUp: boolean;
  /** Book receipts not yet on the statement. */
  depositsInTransit: number;
  /** Book payments not yet on the statement (unpresented cheques). */
  outstandingPayments: number;
  /** Statement deposits not yet in the books (interest, direct credits). */
  unrecordedCredits: number;
  /** Statement withdrawals not yet in the books (bank charges, direct debits). */
  unrecordedDebits: number;
  adjustedBankBalance: number;
  adjustedBookBalance: number;
  difference: number;
  statementLines: number;
  matchedStatementLines: number;
  unmatchedStatementLines: number;
  unmatchedBookLines: number;
}

/**
 * Bank reconciliation (GAP-23): statement lines imported per bank account are
 * matched against the ledger lines posted to that bank's ledger account
 * (payments, receipts, journals). Matching is one statement line to one or
 * more ledger lines (or the reverse) for the same amount. Lines the bank has
 * and the books don't (charges, interest) are posted from here as adjusting
 * entries. A reconciliation completes only when every statement line in the
 * period is matched and the adjusted bank balance equals the adjusted book
 * balance; another user approves it.
 */
@Injectable()
export class BankReconciliationService {
  constructor(
    @InjectRepository(BankReconciliation)
    private readonly recRepo: Repository<BankReconciliation>,
    @InjectRepository(BankStatement)
    private readonly statementRepo: Repository<BankStatement>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
  ) {}

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  private async bankAccount(manager: EntityManager, id: string): Promise<BankAccount> {
    const bank = await manager.findOne(BankAccount, { where: { id } });
    if (!bank) {
      throw new NotFoundException('Bank account not found');
    }
    return bank;
  }

  // ---------------------------------------------------------------- statement lines

  /** Imports statement lines; a line already imported (same date, amounts, reference, text) is skipped. */
  async importStatement(
    bankAccountId: string,
    dto: ImportStatementDto,
  ): Promise<{ imported: number; skipped: number }> {
    return this.dataSource.transaction(async (manager) => {
      const bank = await this.bankAccount(manager, bankAccountId);
      if (bank.status === AccountStatus.CLOSED) {
        throw new BadRequestException(`Bank account ${bank.accountName} is closed`);
      }
      const existing = await manager.find(BankStatement, { where: { bankAccountId } });
      const key = (d: string, dr: number, cr: number, ref: string, text: string) =>
        [d, round2(dr), round2(cr), ref.trim(), text.trim().toLowerCase()].join('|');
      const seen = new Set(
        existing.map((s) =>
          key(
            day(s.transactionDate),
            Number(s.debitAmount),
            Number(s.creditAmount),
            s.referenceNumber ?? '',
            s.description ?? '',
          ),
        ),
      );
      let imported = 0;
      let skipped = 0;
      for (const l of dto.lines) {
        const debit = round2(l.debitAmount ?? 0);
        const credit = round2(l.creditAmount ?? 0);
        if ((debit === 0) === (credit === 0)) {
          throw new BadRequestException(
            `Statement line "${l.description}" on ${l.transactionDate} needs either a debit or a credit amount`,
          );
        }
        const k = key(
          day(l.transactionDate),
          debit,
          credit,
          l.referenceNumber ?? '',
          l.description,
        );
        if (seen.has(k)) {
          skipped++;
          continue;
        }
        seen.add(k);
        await manager.save(
          manager.create(BankStatement, {
            bankAccountId,
            transactionDate: l.transactionDate as any,
            valueDate: (l.valueDate ?? l.transactionDate) as any,
            description: l.description.trim(),
            referenceNumber: l.referenceNumber?.trim() || null,
            chequeNumber: l.chequeNumber?.trim() || null,
            debitAmount: debit,
            creditAmount: credit,
            balance: l.balance ?? 0,
            status: TransactionStatus.UNMATCHED,
            isMatched: false,
          } as Partial<BankStatement>),
        );
        imported++;
      }
      return { imported, skipped };
    });
  }

  listStatementLines(
    bankAccountId: string,
    filters: { from?: string; to?: string; unmatched?: boolean } = {},
  ) {
    const where: any = { bankAccountId };
    if (filters.from && filters.to) where.transactionDate = Between(filters.from, filters.to);
    if (filters.unmatched) where.isMatched = false;
    return this.statementRepo.find({ where, order: { transactionDate: 'ASC', createdAt: 'ASC' } });
  }

  /** Deletes an unmatched statement line imported by mistake. */
  async deleteStatementLine(id: string): Promise<void> {
    const line = await this.statementRepo.findOne({ where: { id } });
    if (!line) throw new NotFoundException('Statement line not found');
    if (line.isMatched) {
      throw new BadRequestException('A matched statement line cannot be deleted; unmatch it first');
    }
    await this.statementRepo.delete({ id });
  }

  // ---------------------------------------------------------------- reconciliations

  list(bankAccountId?: string) {
    return this.recRepo.find({
      where: bankAccountId ? { bankAccountId } : {},
      relations: ['bankAccount'],
      order: { statementEndDate: 'DESC', createdAt: 'DESC' },
    });
  }

  async start(dto: StartReconciliationDto) {
    if (dto.statementEndDate < dto.statementStartDate) {
      throw new BadRequestException('The statement end date is before its start date');
    }
    const id = await this.dataSource.transaction(async (manager) => {
      const bank = await manager.findOne(BankAccount, {
        where: { id: dto.bankAccountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!bank) throw new NotFoundException('Bank account not found');
      if (!bank.glAccountId) {
        throw new BadRequestException(
          `Link bank account ${bank.accountName} to its ledger account before reconciling it`,
        );
      }
      const open = await manager.findOne(BankReconciliation, {
        where: { bankAccountId: bank.id, status: ReconciliationStatus.IN_PROGRESS },
      });
      if (open) {
        throw new ConflictException(
          `Reconciliation ${open.reconciliationNumber} is still in progress for this account`,
        );
      }
      const lastDone = await manager.findOne(BankReconciliation, {
        where: { bankAccountId: bank.id },
        order: { statementEndDate: 'DESC' },
      });
      if (lastDone && day(lastDone.statementEndDate) >= dto.statementStartDate) {
        throw new BadRequestException(
          `This account is reconciled up to ${day(lastDone.statementEndDate)}; start after that date`,
        );
      }
      const number = await nextDocumentNumber(manager, BankReconciliation, 'reconciliationNumber', {
        prefix: `BRS-${dto.statementEndDate.slice(0, 4)}-`,
        width: 5,
      });
      const dayBefore = new Date(new Date(dto.statementStartDate).getTime() - 86_400_000)
        .toISOString()
        .slice(0, 10);
      const rec = await manager.save(
        manager.create(BankReconciliation, {
          reconciliationNumber: number,
          bankAccountId: bank.id,
          reconciliationDate: new Date().toISOString().slice(0, 10) as any,
          statementStartDate: dto.statementStartDate as any,
          statementEndDate: dto.statementEndDate as any,
          openingBalancePerBank: round2(dto.openingBalancePerBank),
          closingBalancePerBank: round2(dto.closingBalancePerBank),
          openingBalancePerBooks: await this.ledgerBalance(manager, bank.glAccountId, dayBefore),
          closingBalancePerBooks: await this.ledgerBalance(
            manager,
            bank.glAccountId,
            dto.statementEndDate,
          ),
          status: ReconciliationStatus.IN_PROGRESS,
          notes: dto.notes,
          createdBy: this.actor(),
          updatedBy: this.actor(),
        } as Partial<BankReconciliation>),
      );
      return rec.id;
    });
    return this.workspace(id);
  }

  private async ledgerBalance(
    manager: EntityManager,
    glAccountId: string,
    upTo: string,
  ): Promise<number> {
    const raw = await manager
      .getRepository(GeneralLedger)
      .createQueryBuilder('gl')
      .select('COALESCE(SUM(gl.debitAmount - gl.creditAmount), 0)', 'balance')
      .where('gl.accountId = :glAccountId', { glAccountId })
      .andWhere('gl.status = :posted', { posted: EntryStatus.POSTED })
      .andWhere('gl.postingDate <= :upTo', { upTo })
      .getRawOne();
    return round2(Number(raw?.balance ?? 0));
  }

  private async getRec(
    manager: EntityManager,
    id: string,
    lock = false,
  ): Promise<BankReconciliation> {
    const rec = await manager.findOne(BankReconciliation, {
      where: { id },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!rec) throw new NotFoundException('Reconciliation not found');
    return rec;
  }

  private assertInProgress(rec: BankReconciliation) {
    if (rec.status !== ReconciliationStatus.IN_PROGRESS) {
      throw new BadRequestException(
        `Reconciliation ${rec.reconciliationNumber} is ${rec.status.toLowerCase()}`,
      );
    }
  }

  /** Statement lines of the period and ledger lines up to its end that are open or matched here. */
  private async items(manager: EntityManager, rec: BankReconciliation, bank: BankAccount) {
    const start = day(rec.statementStartDate);
    const end = day(rec.statementEndDate);
    const matches = await manager.find(ReconciliationMatch, {
      where: { reconciliationId: rec.id },
      order: { createdAt: 'ASC' },
    });
    const matchedStatementIds = new Set(matches.map((m) => m.bankStatementId));
    const matchedLedgerIds = new Set(matches.map((m) => m.generalLedgerId));

    const statementLines = (
      await manager.find(BankStatement, {
        where: { bankAccountId: bank.id, transactionDate: LessThanOrEqual(end as any) },
        order: { transactionDate: 'ASC', createdAt: 'ASC' },
      })
    ).filter(
      (s) =>
        (day(s.transactionDate) >= start && (!s.isMatched || matchedStatementIds.has(s.id))) ||
        // Earlier lines still unmatched carry forward into this reconciliation.
        (!s.isMatched && day(s.transactionDate) < start),
    );

    const ledgerLines = bank.glAccountId
      ? (
          await manager.find(GeneralLedger, {
            where: {
              accountId: bank.glAccountId,
              status: EntryStatus.POSTED,
              postingDate: LessThanOrEqual(end as any),
            },
            order: { postingDate: 'ASC', transactionNumber: 'ASC' },
          })
        ).filter((g) => !g.isReconciled || matchedLedgerIds.has(g.id))
      : [];
    return { matches, statementLines, ledgerLines };
  }

  private summarize(
    rec: BankReconciliation,
    statementLines: BankStatement[],
    ledgerLines: GeneralLedger[],
    bookBalance: number,
  ): ReconciliationSummary {
    const start = day(rec.statementStartDate);
    const inPeriod = statementLines.filter((s) => day(s.transactionDate) >= start);
    const unmatchedStatement = statementLines.filter((s) => !s.isMatched);
    const unmatchedLedger = ledgerLines.filter((g) => !g.isReconciled);
    const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));
    const depositsInTransit = sum(unmatchedLedger.map((g) => Math.max(ledgerAmount(g), 0)));
    const outstandingPayments = sum(unmatchedLedger.map((g) => Math.max(-ledgerAmount(g), 0)));
    const unrecordedCredits = sum(unmatchedStatement.map((s) => Math.max(statementAmount(s), 0)));
    const unrecordedDebits = sum(unmatchedStatement.map((s) => Math.max(-statementAmount(s), 0)));
    const bankBalance = round2(Number(rec.closingBalancePerBank));
    const statementComputedClosing = round2(
      Number(rec.openingBalancePerBank) + sum(inPeriod.map(statementAmount)),
    );
    const adjustedBankBalance = round2(bankBalance + depositsInTransit - outstandingPayments);
    const adjustedBookBalance = round2(bookBalance + unrecordedCredits - unrecordedDebits);
    return {
      bookBalance,
      bankBalance,
      statementComputedClosing,
      statementAddsUp: statementComputedClosing === bankBalance,
      depositsInTransit,
      outstandingPayments,
      unrecordedCredits,
      unrecordedDebits,
      adjustedBankBalance,
      adjustedBookBalance,
      difference: round2(adjustedBankBalance - adjustedBookBalance),
      statementLines: statementLines.length,
      matchedStatementLines: statementLines.length - unmatchedStatement.length,
      unmatchedStatementLines: unmatchedStatement.length,
      unmatchedBookLines: unmatchedLedger.length,
    };
  }

  /** Everything the reconciliation screen needs: header, both sides, matches and the proof. */
  async workspace(id: string) {
    const manager = this.dataSource.manager;
    const rec = await this.getRec(manager, id);
    const bank = await this.bankAccount(manager, rec.bankAccountId);
    const { matches, statementLines, ledgerLines } = await this.items(manager, rec, bank);
    const bookBalance =
      rec.status === ReconciliationStatus.IN_PROGRESS && bank.glAccountId
        ? await this.ledgerBalance(manager, bank.glAccountId, day(rec.statementEndDate))
        : round2(Number(rec.closingBalancePerBooks));
    return {
      reconciliation: rec,
      bankAccount: {
        id: bank.id,
        accountName: bank.accountName,
        bankName: bank.bankName,
        accountNumber: bank.accountNumber,
        currency: bank.currency,
        glAccountId: bank.glAccountId,
      },
      statementLines,
      ledgerLines: ledgerLines.map((g) => ({
        id: g.id,
        postingDate: g.postingDate,
        transactionNumber: g.transactionNumber,
        referenceType: g.referenceType,
        referenceId: g.referenceId,
        referenceNumber: g.referenceNumber,
        description: g.description,
        partyName: g.partyName,
        debitAmount: Number(g.debitAmount),
        creditAmount: Number(g.creditAmount),
        isReconciled: g.isReconciled,
      })),
      matches,
      summary: this.summarize(rec, statementLines, ledgerLines, bookBalance),
    };
  }

  /**
   * Matches what is unambiguous: same amount and either the same reference
   * (cheque or UTR number in the ledger reference or text) or the only
   * candidate within three days.
   */
  async autoMatch(id: string): Promise<{ matched: number }> {
    let matched = 0;
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      this.assertInProgress(rec);
      const bank = await this.bankAccount(manager, rec.bankAccountId);
      const { statementLines, ledgerLines } = await this.items(manager, rec, bank);
      const openLedger = ledgerLines.filter((g) => !g.isReconciled);
      for (const s of statementLines.filter((x) => !x.isMatched)) {
        const amount = statementAmount(s);
        const sameAmount = openLedger.filter((g) => ledgerAmount(g) === amount);
        if (sameAmount.length === 0) continue;
        const refs = [s.referenceNumber, s.chequeNumber]
          .map((r) => (r ?? '').trim().toLowerCase())
          .filter((r) => r.length >= 3);
        const byRef = refs.length
          ? sameAmount.filter((g) =>
              refs.some(
                (r) =>
                  (g.referenceNumber ?? '').toLowerCase().includes(r) ||
                  (g.description ?? '').toLowerCase().includes(r),
              ),
            )
          : [];
        const near = sameAmount.filter(
          (g) => daysApart(day(g.postingDate), day(s.transactionDate)) <= 3,
        );
        const pick =
          byRef.length === 1 ? byRef[0] : byRef.length === 0 && near.length === 1 ? near[0] : null;
        if (!pick) continue;
        await this.saveMatch(manager, rec, [s], [pick], 'Automatic', byRef.length === 1 ? 100 : 80);
        openLedger.splice(openLedger.indexOf(pick), 1);
        matched++;
      }
    });
    return { matched };
  }

  async match(id: string, dto: MatchDto) {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      this.assertInProgress(rec);
      const bank = await this.bankAccount(manager, rec.bankAccountId);
      if (dto.statementLineIds.length > 1 && dto.generalLedgerIds.length > 1) {
        throw new BadRequestException(
          'Match one statement line to several ledger lines, or several statement lines to one ledger line',
        );
      }
      const statements = await manager.find(BankStatement, {
        where: { id: In(dto.statementLineIds), bankAccountId: bank.id },
        lock: { mode: 'pessimistic_write' },
      });
      const ledgers = await manager.find(GeneralLedger, {
        where: {
          id: In(dto.generalLedgerIds),
          accountId: bank.glAccountId,
          status: EntryStatus.POSTED,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (statements.length !== new Set(dto.statementLineIds).size) {
        throw new BadRequestException('A statement line is not on this bank account');
      }
      if (ledgers.length !== new Set(dto.generalLedgerIds).size) {
        throw new BadRequestException(
          "A ledger line is not a posted line on this bank's ledger account",
        );
      }
      if (statements.some((s) => s.isMatched))
        throw new BadRequestException('A statement line is already matched');
      if (ledgers.some((g) => g.isReconciled))
        throw new BadRequestException('A ledger line is already reconciled');
      if (statements.some((s) => day(s.transactionDate) > day(rec.statementEndDate))) {
        throw new BadRequestException('A statement line is after the statement end date');
      }
      if (ledgers.some((g) => day(g.postingDate) > day(rec.statementEndDate))) {
        throw new BadRequestException('A ledger line is after the statement end date');
      }
      const bankSide = round2(statements.reduce((a, s) => a + statementAmount(s), 0));
      const bookSide = round2(ledgers.reduce((a, g) => a + ledgerAmount(g), 0));
      if (bankSide !== bookSide) {
        throw new BadRequestException(
          `Amounts differ: statement ${bankSide.toFixed(2)}, ledger ${bookSide.toFixed(2)}`,
        );
      }
      await this.saveMatch(manager, rec, statements, ledgers, 'Manual', null, dto.notes);
    });
    return this.workspace(id);
  }

  private async saveMatch(
    manager: EntityManager,
    rec: BankReconciliation,
    statements: BankStatement[],
    ledgers: GeneralLedger[],
    matchType: string,
    confidence: number | null,
    notes?: string,
  ) {
    const group = randomUUID();
    const today = new Date().toISOString().slice(0, 10);
    const actor = this.actor();
    // One row per pair; with one side single, each row carries the other side's amount.
    const pairs =
      statements.length === 1
        ? ledgers.map((g) => ({ s: statements[0], g, amount: Math.abs(ledgerAmount(g)) }))
        : statements.map((s) => ({ s, g: ledgers[0], amount: Math.abs(statementAmount(s)) }));
    for (const p of pairs) {
      await manager.save(
        manager.create(ReconciliationMatch, {
          reconciliationId: rec.id,
          matchGroup: group,
          bankStatementId: p.s.id,
          generalLedgerId: p.g.id,
          paymentId: p.g.referenceType === 'Payment' ? p.g.referenceId : null,
          matchType,
          amount: p.amount,
          matchedDate: today as any,
          matchedBy: actor,
          confidenceScore: confidence,
          notes,
        } as Partial<ReconciliationMatch>),
      );
    }
    await manager.update(BankStatement, { id: In(statements.map((s) => s.id)) }, {
      isMatched: true,
      reconciliationId: rec.id,
      status:
        matchType === 'Automatic' ? TransactionStatus.MATCHED : TransactionStatus.MANUALLY_MATCHED,
      matchedPaymentId: pairs.find((p) => p.g.referenceType === 'Payment')?.g.referenceId ?? null,
    } as any);
    await manager.update(
      GeneralLedger,
      { id: In(ledgers.map((g) => g.id)) },
      { isReconciled: true, reconciledDate: today as any, reconciledBy: actor },
    );
  }

  async unmatch(id: string, matchGroup: string) {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      this.assertInProgress(rec);
      const rows = await manager.find(ReconciliationMatch, {
        where: { reconciliationId: id, matchGroup },
      });
      if (rows.length === 0) throw new NotFoundException('Match not found');
      await this.release(manager, rows);
    });
    return this.workspace(id);
  }

  private async release(manager: EntityManager, rows: ReconciliationMatch[]) {
    const statementIds = [...new Set(rows.map((r) => r.bankStatementId).filter(Boolean))];
    const ledgerIds = [...new Set(rows.map((r) => r.generalLedgerId).filter(Boolean))];
    if (statementIds.length) {
      await manager.update(BankStatement, { id: In(statementIds) }, {
        isMatched: false,
        reconciliationId: null,
        status: TransactionStatus.UNMATCHED,
        matchedPaymentId: null,
      } as any);
    }
    if (ledgerIds.length) {
      await manager.update(GeneralLedger, { id: In(ledgerIds) }, {
        isReconciled: false,
        reconciledDate: null,
        reconciledBy: null,
      } as any);
    }
    await manager.delete(ReconciliationMatch, { id: In(rows.map((r) => r.id)) });
  }

  /**
   * Records an unmatched statement line in the books (bank charges, interest,
   * a direct debit) by posting it against the chosen account, and matches it.
   */
  async postAdjustment(id: string, dto: StatementAdjustmentDto) {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      this.assertInProgress(rec);
      const bank = await this.bankAccount(manager, rec.bankAccountId);
      const line = await manager.findOne(BankStatement, {
        where: { id: dto.statementLineId, bankAccountId: bank.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!line) throw new NotFoundException('Statement line not found on this bank account');
      if (line.isMatched) throw new BadRequestException('The statement line is already matched');
      if (day(line.transactionDate) > day(rec.statementEndDate)) {
        throw new BadRequestException('The statement line is after the statement end date');
      }
      const counter = await manager.findOne(ChartOfAccounts, { where: { id: dto.accountId } });
      if (!counter || !counter.isActive || counter.allowPosting === false) {
        throw new BadRequestException('Choose an active ledger account that accepts postings');
      }
      if (counter.id === bank.glAccountId) {
        throw new BadRequestException("The other side cannot be the bank's own ledger account");
      }
      const amount = statementAmount(line);
      const text = dto.description?.trim() || line.description;
      const journal = await this.ledger.post(manager, {
        sourceType: 'Bank Statement Line',
        sourceId: line.id,
        reference: line.referenceNumber || rec.reconciliationNumber,
        date: new Date(day(line.transactionDate)),
        description: `${bank.accountName}: ${text}`,
        transactionType:
          counter.accountType === AccountType.INCOME || amount > 0
            ? TransactionType.RECEIPT
            : TransactionType.PAYMENT,
        lines: [
          {
            accountId: bank.glAccountId,
            debit: amount > 0 ? amount : 0,
            credit: amount < 0 ? -amount : 0,
            description: text,
          },
          {
            accountId: counter.id,
            debit: amount < 0 ? -amount : 0,
            credit: amount > 0 ? amount : 0,
            description: text,
          },
        ],
        postedBy: this.actor(),
      });
      const bankLine = await manager.findOne(GeneralLedger, {
        where: { journalEntryId: journal.id, accountId: bank.glAccountId },
      });
      if (!bankLine) throw new BadRequestException('The adjusting entry has no bank line');
      await this.saveMatch(
        manager,
        rec,
        [line],
        [bankLine],
        'Adjustment',
        null,
        `Adjusting entry ${journal.journalNumber}`,
      );
    });
    return this.workspace(id);
  }

  /** Completes a balanced reconciliation: every statement line matched, no difference, statement adds up. */
  async complete(id: string, notes?: string) {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      this.assertInProgress(rec);
      const bank = await this.bankAccount(manager, rec.bankAccountId);
      const { statementLines, ledgerLines, matches } = await this.items(manager, rec, bank);
      const bookBalance = await this.ledgerBalance(
        manager,
        bank.glAccountId,
        day(rec.statementEndDate),
      );
      const s = this.summarize(rec, statementLines, ledgerLines, bookBalance);
      if (s.statementLines === 0) {
        throw new BadRequestException('Import the bank statement for this period first');
      }
      if (!s.statementAddsUp) {
        throw new BadRequestException(
          `The statement lines do not add up: opening ${Number(rec.openingBalancePerBank).toFixed(2)} plus lines gives ${s.statementComputedClosing.toFixed(2)}, the statement closes at ${s.bankBalance.toFixed(2)}`,
        );
      }
      if (s.unmatchedStatementLines > 0) {
        throw new BadRequestException(
          `${s.unmatchedStatementLines} statement line(s) are not matched; match them or post them as adjusting entries`,
        );
      }
      if (s.difference !== 0) {
        throw new BadRequestException(`The reconciliation is out by ${s.difference.toFixed(2)}`);
      }
      const actor = this.actor();
      const now = new Date();
      await manager.update(
        BankReconciliation,
        { id },
        {
          status: ReconciliationStatus.COMPLETED,
          isBalanced: true,
          closingBalancePerBooks: bookBalance,
          totalTransactions: s.statementLines,
          matchedTransactions: s.matchedStatementLines,
          unmatchedBankTransactions: s.unmatchedStatementLines,
          unmatchedBookTransactions: s.unmatchedBookLines,
          totalDifference: s.difference,
          unreconciledDebits: s.outstandingPayments,
          unreconciledCredits: s.depositsInTransit,
          reconciledBy: actor,
          reconciledAt: now,
          updatedBy: actor,
          ...(notes ? { notes } : {}),
        },
      );
      // Payments whose bank line cleared are reconciled.
      const paymentIds = [
        ...new Set(matches.map((m) => m.paymentId).filter((p): p is string => !!p)),
      ];
      if (paymentIds.length) {
        const payments = await manager.find(Payment, { where: { id: In(paymentIds) } });
        for (const p of payments) {
          await manager.update(
            Payment,
            { id: p.id },
            {
              isReconciled: true,
              reconciledDate: day(rec.statementEndDate) as any,
              reconciledBy: actor,
              ...([PaymentStatus.APPROVED, PaymentStatus.PROCESSED].includes(p.status)
                ? { status: PaymentStatus.RECONCILED }
                : {}),
            },
          );
        }
      }
    });
    return this.workspace(id);
  }

  /** A second person approves a completed reconciliation; the bank account is then reconciled to its end date. */
  async approve(id: string, notes?: string) {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      if (rec.status !== ReconciliationStatus.COMPLETED) {
        throw new BadRequestException(
          `Only a completed reconciliation can be approved (this one is ${rec.status})`,
        );
      }
      assertNotOwnRecord({ createdBy: rec.createdBy, preparedBy: rec.reconciledBy });
      const actor = this.actor();
      await manager.update(
        BankReconciliation,
        { id },
        {
          status: ReconciliationStatus.APPROVED,
          approvedBy: actor,
          approvedAt: new Date(),
          updatedBy: actor,
          ...(notes ? { notes: [rec.notes, notes].filter(Boolean).join('\n') } : {}),
        },
      );
      await manager.update(
        BankAccount,
        { id: rec.bankAccountId },
        {
          lastReconciledDate: day(rec.statementEndDate) as any,
          lastReconciledBalance: Number(rec.closingBalancePerBank),
          isReconciledUptoDate: true,
          currentBalance: Number(rec.closingBalancePerBank),
          balanceAsOfDate: day(rec.statementEndDate) as any,
        },
      );
    });
    return this.workspace(id);
  }

  /** Reopens a completed (not yet approved) reconciliation for correction. */
  async reopen(id: string) {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      if (rec.status !== ReconciliationStatus.COMPLETED) {
        throw new BadRequestException(
          'Only a completed, unapproved reconciliation can be reopened',
        );
      }
      const later = await manager.findOne(BankReconciliation, {
        where: {
          bankAccountId: rec.bankAccountId,
          statementStartDate: Between(day(rec.statementEndDate), '9999-12-31') as any,
        },
      });
      if (later) {
        throw new BadRequestException(
          `A later reconciliation (${later.reconciliationNumber}) exists`,
        );
      }
      await manager.update(BankReconciliation, { id }, {
        status: ReconciliationStatus.IN_PROGRESS,
        isBalanced: false,
        reconciledBy: null,
        reconciledAt: null,
        updatedBy: this.actor(),
      } as any);
    });
    return this.workspace(id);
  }

  /** Discards an in-progress reconciliation and releases everything it matched. */
  async cancel(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const rec = await this.getRec(manager, id, true);
      this.assertInProgress(rec);
      const rows = await manager.find(ReconciliationMatch, { where: { reconciliationId: id } });
      if (rows.length) await this.release(manager, rows);
      await manager.update(BankStatement, { reconciliationId: id }, {
        reconciliationId: null,
      } as any);
      await manager.delete(BankReconciliation, { id });
    });
  }
}
