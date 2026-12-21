import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { EntityManager, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { nextSequentialNumber } from '../../../common/numbering';
import { FinancialPeriod, PeriodStatus, PeriodType } from '../entities/financial-period.entity';
import { TransactionType } from '../entities/general-ledger.entity';
import {
  JournalEntry,
  JournalEntryLine,
  JournalStatus,
  JournalType,
} from '../entities/journal-entry.entity';
import { JournalEntryService } from '../services/journal-entry.service';
import { PostingAccountsService } from './posting-accounts.service';
import { PostingKey } from './posting-keys';

export interface PostingLine {
  /** Either a posting key (resolved per company) or an account id. */
  key?: PostingKey;
  accountId?: string;
  debit?: number;
  credit?: number;
  description?: string;
  partyId?: string;
  partyName?: string;
  partyType?: string;
  project?: string;
}

export interface PostingDocument {
  /** Kind of document, e.g. 'Invoice'; with sourceId it identifies the posting. */
  sourceType: string;
  sourceId: string;
  /** Document number, shown on the journal and every ledger line. */
  reference: string;
  date: Date;
  description: string;
  transactionType: TransactionType;
  lines: PostingLine[];
  postedBy?: string;
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Turns a business document into a posted, balanced journal entry and its
 * general-ledger lines, inside the caller's transaction (GAP-14). The document
 * and its ledger impact commit or roll back together, and a document posts
 * at most once (unique company + sourceType + sourceId).
 */
@Injectable()
export class LedgerPostingService {
  constructor(
    private readonly accounts: PostingAccountsService,
    private readonly journals: JournalEntryService,
  ) {}

  async post(manager: EntityManager, doc: PostingDocument): Promise<JournalEntry> {
    // Each line ends up on one side; a negative amount is the same entry on the other side.
    const lines = doc.lines
      .map((l) => {
        const net = round2((l.debit ?? 0) - (l.credit ?? 0));
        return { ...l, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 };
      })
      .filter((l) => l.debit !== 0 || l.credit !== 0);
    if (lines.length < 2) {
      throw new BadRequestException(`${doc.sourceType} ${doc.reference} has nothing to post`);
    }
    const totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
    const totalCredit = round2(lines.reduce((s, l) => s + l.credit, 0));
    if (totalDebit !== totalCredit) {
      throw new BadRequestException(
        `${doc.sourceType} ${doc.reference} does not balance: debit ${totalDebit}, credit ${totalCredit}`,
      );
    }

    const already = await manager.findOne(JournalEntry, {
      where: { sourceType: doc.sourceType, sourceId: doc.sourceId },
    });
    if (already) {
      throw new ConflictException(
        `${doc.sourceType} ${doc.reference} is already posted (${already.journalNumber})`,
      );
    }

    const period = await this.openPeriod(manager, doc.date);
    const year = doc.date.getFullYear();
    const journalNumber = await nextSequentialNumber(manager, JournalEntry, 'journalNumber', {
      prefix: `JE-${year}-`,
      width: 6,
    });

    const entry = await manager.save(
      manager.create(JournalEntry, {
        journalNumber,
        journalType: JournalType.STANDARD,
        periodId: period.id,
        journalDate: doc.date,
        postingDate: doc.date,
        description: doc.description,
        referenceNumber: doc.reference,
        sourceType: doc.sourceType,
        sourceId: doc.sourceId,
        status: JournalStatus.APPROVED,
        totalDebit,
        totalCredit,
        isBalanced: true,
        approvedBy: doc.postedBy ?? 'system',
        approvedAt: new Date(),
        createdBy: doc.postedBy ?? 'system',
      } as Partial<JournalEntry>),
    );

    let lineNumber = 0;
    for (const l of lines) {
      const accountId = l.accountId ?? (await this.accounts.resolve(manager, l.key!));
      await manager.save(
        manager.create(JournalEntryLine, {
          journalEntryId: entry.id,
          lineNumber: ++lineNumber,
          accountId,
          description: l.description ?? doc.description,
          debitAmount: l.debit,
          creditAmount: l.credit,
          partyId: l.partyId,
          partyName: l.partyName,
          partyType: l.partyType,
          project: l.project,
        } as Partial<JournalEntryLine>),
      );
    }

    await this.journals.postWithin(manager, entry, doc.postedBy ?? 'system', {
      transactionType: doc.transactionType,
      referenceType: doc.sourceType,
      referenceId: doc.sourceId,
      referenceNumber: doc.reference,
    });
    return entry;
  }

  /** The open accounting period containing `date` (a month, if the calendar has months). */
  private async openPeriod(manager: EntityManager, date: Date): Promise<FinancialPeriod> {
    const day = date.toISOString().slice(0, 10);
    const periods = await manager.find(FinancialPeriod, {
      where: { startDate: LessThanOrEqual(day as any), endDate: MoreThanOrEqual(day as any) },
    });
    const period =
      periods.find((p) => p.periodType === PeriodType.MONTH) ??
      periods.sort((a, b) => +new Date(a.endDate) - +new Date(b.endDate))[0];
    if (!period) {
      throw new BadRequestException(
        `No accounting period covers ${day}; set up the financial year first`,
      );
    }
    if (period.status !== PeriodStatus.OPEN) {
      throw new BadRequestException(
        `Accounting period ${period.periodName} is ${period.status.toLowerCase()}`,
      );
    }
    return period;
  }
}
