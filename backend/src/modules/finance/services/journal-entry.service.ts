import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, In } from 'typeorm';
import { ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { nextSequentialNumber } from '../../../common/numbering';
import {
  JournalEntry,
  JournalEntryLine,
  JournalStatus,
  JournalType,
} from '../entities/journal-entry.entity';
import { EntryStatus, GeneralLedger, TransactionType } from '../entities/general-ledger.entity';
import { CreateJournalEntryDto, UpdateJournalEntryDto, JournalEntryResponseDto } from '../dto';

import { assertPostingPeriodOpen, periodForDate } from './financial-period.service';
import { voucherTypeOf } from '../books/voucher-types';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';

/** The signed-in user; the body value is only used outside a request (jobs, tests). */
function sessionActor(fallback?: string): string {
  return TenantContext.current()?.username ?? fallback ?? 'system';
}
/** Optional and memorandum vouchers stay outside the books until someone makes them regular. */
function assertInBooks(entry: Pick<JournalEntry, 'voucherNature'>): void {
  if (entry.voucherNature === 'Optional' || entry.voucherNature === 'Memorandum') {
    throw new BadRequestException(
      `This voucher is ${entry.voucherNature.toLowerCase()}; make it regular first`,
    );
  }
}

@Injectable()
export class JournalEntryService {
  constructor(
    @InjectRepository(JournalEntry)
    private readonly journalEntryRepository: Repository<JournalEntry>,
    @InjectRepository(JournalEntryLine)
    private readonly journalEntryLineRepository: Repository<JournalEntryLine>,
    @InjectRepository(GeneralLedger)
    private readonly generalLedgerRepository: Repository<GeneralLedger>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: CreateJournalEntryDto): Promise<JournalEntryResponseDto> {
    // Validate that the entry is balanced
    const totalDebit = createDto.lines.reduce((sum, line) => sum + line.debitAmount, 0);
    const totalCredit = createDto.lines.reduce((sum, line) => sum + line.creditAmount, 0);

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new BadRequestException(
        `Journal entry is not balanced. Debit: ${totalDebit}, Credit: ${totalCredit}`,
      );
    }

    const createdId = await this.dataSource.transaction(async (manager) => {
      // Generate journal number
      const journalNumber = await this.generateJournalNumber(manager);

      // Lines are saved separately below. Leaving them on the header would
      // make the cascade on JournalEntry.lines insert every line twice.
      const { lines: _lines, ...header } = createDto;
      const journalEntry = manager.create(JournalEntry, {
        ...header,
        journalNumber,
        totalDebit,
        totalCredit,
        isBalanced: true,
        status: JournalStatus.DRAFT,
        createdBy: sessionActor(),
      });

      const savedJournal = await manager.save(JournalEntry, journalEntry);

      // Create journal entry lines
      const lines = createDto.lines.map((lineDto, index) => {
        return manager.create(JournalEntryLine, {
          ...lineDto,
          journalEntryId: savedJournal.id,
        });
      });

      await manager.save(JournalEntryLine, lines);

      return savedJournal.id;
    });
    // Read after commit: the repository uses its own connection and
    // would not see this transaction's rows.
    return this.findOne(createdId);
  }

  async findAll(filters?: {
    status?: string;
    journalType?: string;
    periodId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<JournalEntryResponseDto[]> {
    const query = this.journalEntryRepository.createQueryBuilder('journalEntry');

    // Templates are patterns for new entries, listed by getTemplates.
    query.andWhere('journalEntry.isTemplate IS NOT TRUE');

    if (filters?.status) {
      query.andWhere('journalEntry.status = :status', {
        status: filters.status,
      });
    }

    if (filters?.journalType) {
      query.andWhere('journalEntry.journalType = :journalType', {
        journalType: filters.journalType,
      });
    }

    if (filters?.periodId) {
      query.andWhere('journalEntry.periodId = :periodId', {
        periodId: filters.periodId,
      });
    }

    if (filters?.startDate) {
      query.andWhere('journalEntry.journalDate >= :startDate', {
        startDate: filters.startDate,
      });
    }

    if (filters?.endDate) {
      query.andWhere('journalEntry.journalDate <= :endDate', {
        endDate: filters.endDate,
      });
    }

    query.orderBy('journalEntry.journalDate', 'DESC');
    query.addOrderBy('journalEntry.journalNumber', 'DESC');

    const journals = await query.getMany();
    return Promise.all(journals.map((j) => this.findOne(j.id)));
  }

  async getTemplates(): Promise<JournalEntryResponseDto[]> {
    const templates = await this.journalEntryRepository.find({
      where: { isTemplate: true },
      order: { templateName: 'ASC' },
    });

    return Promise.all(templates.map((t) => this.findOne(t.id)));
  }

  async getRecurring(): Promise<JournalEntryResponseDto[]> {
    const recurring = await this.journalEntryRepository.find({
      where: { isRecurring: true },
      order: { nextRecurrenceDate: 'ASC' },
    });

    return Promise.all(recurring.map((r) => this.findOne(r.id)));
  }

  async findOne(id: string): Promise<JournalEntryResponseDto> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    const accountIds = [
      ...new Set((journalEntry.lines ?? []).map((l) => l.accountId).filter(Boolean)),
    ];
    const accounts = accountIds.length
      ? await this.dataSource.getRepository(ChartOfAccounts).find({
          where: { id: In(accountIds) },
          select: ['id', 'accountCode', 'accountName'],
        })
      : [];
    return this.mapToResponseDto(journalEntry, new Map(accounts.map((a) => [a.id, a])));
  }

  async update(id: string, updateDto: UpdateJournalEntryDto): Promise<JournalEntryResponseDto> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    if (journalEntry.status === JournalStatus.POSTED) {
      throw new BadRequestException('Cannot update posted journal entry');
    }

    await this.dataSource.transaction(async (manager) => {
      // If lines are being updated, delete old lines and create new ones
      if (updateDto.lines) {
        // Validate balance
        const totalDebit = updateDto.lines.reduce((sum, line) => sum + line.debitAmount, 0);
        const totalCredit = updateDto.lines.reduce((sum, line) => sum + line.creditAmount, 0);

        if (Math.abs(totalDebit - totalCredit) > 0.01) {
          throw new BadRequestException('Journal entry is not balanced');
        }

        // Delete old lines
        await manager.delete(JournalEntryLine, { journalEntryId: id });

        // Create new lines
        const lines = updateDto.lines.map((lineDto) => {
          return manager.create(JournalEntryLine, {
            ...lineDto,
            journalEntryId: id,
          });
        });

        await manager.save(JournalEntryLine, lines);

        journalEntry.totalDebit = totalDebit;
        journalEntry.totalCredit = totalCredit;
        journalEntry.isBalanced = true;
      }

      // Lines were replaced above; keep them off the header so the cascade
      // doesn't save them again.
      const { lines: _lines, ...header } = updateDto;
      Object.assign(journalEntry, header);
      delete (journalEntry as Partial<JournalEntry>).lines;
      await manager.save(JournalEntry, journalEntry);
    });
    // Read after commit: the repository uses its own connection and
    // would not see this transaction's rows.
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    if (journalEntry.status === JournalStatus.POSTED) {
      throw new BadRequestException('Cannot delete posted journal entry');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(JournalEntryLine, { journalEntryId: id });
      await manager.delete(JournalEntry, { id });
    });
  }

  async submit(id: string): Promise<JournalEntryResponseDto> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    if (journalEntry.status !== JournalStatus.DRAFT) {
      throw new BadRequestException('Can only submit draft journal entries');
    }
    assertInBooks(journalEntry);

    if (!journalEntry.isBalanced) {
      throw new BadRequestException('Cannot submit unbalanced journal entry');
    }

    journalEntry.status = JournalStatus.PENDING_APPROVAL;
    journalEntry.submittedBy = sessionActor(journalEntry.submittedBy);
    journalEntry.submittedAt = new Date();

    await this.journalEntryRepository.save(journalEntry);
    return this.findOne(id);
  }

  async approve(id: string, approvedBy: string): Promise<JournalEntryResponseDto> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    if (journalEntry.status !== JournalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Can only approve journal entries pending approval');
    }
    assertInBooks(journalEntry);

    // Whoever raised or submitted the journal may not approve it.
    assertNotOwnRecord(journalEntry as unknown as Record<string, unknown>);
    journalEntry.status = JournalStatus.APPROVED;
    journalEntry.approvedBy = sessionActor(approvedBy);
    journalEntry.approvedAt = new Date();

    await this.journalEntryRepository.save(journalEntry);
    return this.findOne(id);
  }

  async reject(id: string, rejectedBy: string, reason: string): Promise<JournalEntryResponseDto> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    if (journalEntry.status !== JournalStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Can only reject journal entries pending approval');
    }

    if (!reason || !String(reason).trim()) {
      throw new BadRequestException('Give a reason for rejecting the journal');
    }
    assertNotOwnRecord(journalEntry as unknown as Record<string, unknown>);
    journalEntry.status = JournalStatus.REJECTED;
    journalEntry.rejectedBy = sessionActor(rejectedBy);
    journalEntry.rejectedAt = new Date();
    journalEntry.rejectionReason = reason;

    await this.journalEntryRepository.save(journalEntry);
    return this.findOne(id);
  }

  async post(id: string, postedBy: string): Promise<JournalEntryResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      // Re-check under a row lock so two concurrent posts can't both write
      // GL lines.
      const journalEntry = await this.lockStatus(manager, id, JournalStatus.APPROVED, 'post');
      assertInBooks(journalEntry);
      const due = new Date(journalEntry.postingDate).toISOString().slice(0, 10);
      if (
        journalEntry.voucherNature === 'Post-dated' &&
        due > new Date().toISOString().slice(0, 10)
      ) {
        throw new BadRequestException(`This voucher is post-dated; it enters the books on ${due}`);
      }
      await this.postWithin(manager, journalEntry, sessionActor(postedBy));
    });
    // Read after commit: the repository uses its own connection and
    // would not see this transaction's rows.
    return this.findOne(id);
  }

  /** Writes GL lines and marks the journal posted, inside `manager`'s transaction (also used by LedgerPostingService). */
  async postWithin(
    manager: EntityManager,
    journalEntry: JournalEntry,
    postedBy: string,
    source?: {
      transactionType: TransactionType;
      referenceType: string;
      referenceId: string;
      referenceNumber: string;
    },
  ): Promise<void> {
    // Nothing posts into a closed or locked period (GAP-23).
    await assertPostingPeriodOpen(manager, journalEntry.postingDate);
    journalEntry.lines = await manager.find(JournalEntryLine, {
      where: { journalEntryId: journalEntry.id },
      order: { lineNumber: 'ASC' },
    });

    // Create general ledger entries for each line
    for (const line of journalEntry.lines) {
      const glEntry = manager.create(GeneralLedger, {
        accountId: line.accountId,
        periodId: journalEntry.periodId,
        transactionNumber: await this.generateTransactionNumber(manager),
        transactionType: source?.transactionType ?? TransactionType.JOURNAL_ENTRY,
        postingDate: journalEntry.postingDate,
        transactionDate: journalEntry.journalDate,
        debitAmount: line.debitAmount,
        creditAmount: line.creditAmount,
        netAmount: line.debitAmount - line.creditAmount,
        description: line.description,
        referenceNumber: source?.referenceNumber ?? journalEntry.journalNumber,
        referenceType: source?.referenceType ?? 'Journal Entry',
        referenceId: source?.referenceId ?? journalEntry.id,
        costCenter: line.costCenter,
        department: line.department,
        project: line.project,
        location: line.location,
        partyId: line.partyId,
        partyName: line.partyName,
        partyType: line.partyType,
        status: EntryStatus.POSTED,
        postedBy: postedBy,
        postedAt: new Date(),
        journalEntryId: journalEntry.id,
        lineNumber: line.lineNumber,
      });

      const savedGLEntry = await manager.save(GeneralLedger, glEntry);

      // Update journal entry line with GL entry reference
      line.generalLedgerId = savedGLEntry.id;
      await manager.save(JournalEntryLine, line);
    }

    // Update journal entry status
    journalEntry.status = JournalStatus.POSTED;
    journalEntry.postedBy = postedBy;
    journalEntry.postedAt = new Date();

    await manager.save(JournalEntry, journalEntry);
  }

  async reverse(
    id: string,
    reverseData: {
      reversedBy: string;
      reversalDate: string;
      reason?: string;
    },
  ): Promise<JournalEntryResponseDto> {
    const journalEntry = await this.journalEntryRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!journalEntry) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }

    if (journalEntry.status !== JournalStatus.POSTED) {
      throw new BadRequestException('Can only reverse posted journal entries');
    }

    if (journalEntry.isReversed) {
      throw new BadRequestException('Journal entry already reversed');
    }

    await this.dataSource.transaction(async (manager) => {
      // Re-check under a row lock so a journal can't be reversed twice.
      const current = await this.lockStatus(manager, id, JournalStatus.POSTED, 'reverse');
      if (current.isReversed) {
        throw new BadRequestException('Journal entry already reversed');
      }

      // Create reversal journal entry
      const reversalJournal = manager.create(JournalEntry, {
        journalNumber: await this.generateJournalNumber(manager),
        journalType: JournalType.REVERSING,
        // The period of the reversal, which can be later than the original's.
        periodId: (await periodForDate(manager, reverseData.reversalDate)).id,
        voucherType: journalEntry.voucherType,
        journalDate: new Date(reverseData.reversalDate),
        postingDate: new Date(reverseData.reversalDate),
        description: `Reversal of ${journalEntry.journalNumber}. ${reverseData.reason || ''}`,
        referenceNumber: journalEntry.journalNumber,
        status: JournalStatus.APPROVED,
        totalDebit: journalEntry.totalCredit, // Flip debit and credit
        totalCredit: journalEntry.totalDebit,
        isBalanced: true,
      });

      const savedReversalJournal = await manager.save(JournalEntry, reversalJournal);

      // Create reversal lines (flip debit and credit)
      for (const line of journalEntry.lines) {
        const reversalLine = manager.create(JournalEntryLine, {
          journalEntryId: savedReversalJournal.id,
          lineNumber: line.lineNumber,
          accountId: line.accountId,
          description: `Reversal: ${line.description}`,
          debitAmount: line.creditAmount, // Flip
          creditAmount: line.debitAmount, // Flip
          costCenter: line.costCenter,
          department: line.department,
          project: line.project,
          location: line.location,
          partyId: line.partyId,
          partyName: line.partyName,
          partyType: line.partyType,
        });

        await manager.save(JournalEntryLine, reversalLine);
      }

      // Post the reversal journal automatically, in this same transaction
      await this.postWithin(manager, savedReversalJournal, sessionActor(reverseData.reversedBy));

      // Mark original journal as reversed
      journalEntry.isReversed = true;
      journalEntry.reversedBy = sessionActor(reverseData.reversedBy);
      journalEntry.reversedAt = new Date();
      journalEntry.reversalJournalId = savedReversalJournal.id;

      await manager.save(JournalEntry, journalEntry);
    });
    // Read after commit: the repository uses its own connection and
    // would not see this transaction's rows.
    return this.findOne(id);
  }

  async generateRecurring(id: string): Promise<JournalEntryResponseDto> {
    const template = await this.journalEntryRepository.findOne({
      where: { id },
      relations: ['lines'],
    });

    if (!template) {
      throw new NotFoundException(`Recurring journal entry with ID ${id} not found`);
    }

    if (!template.isRecurring) {
      throw new BadRequestException('Journal entry is not recurring');
    }

    // Generate new journal entry based on template, in today's period
    const today = new Date().toISOString().split('T')[0];
    const newEntry = {
      journalType: template.journalType,
      periodId: (await periodForDate(this.dataSource.manager, today)).id,
      journalDate: today,
      postingDate: today,
      description: `${template.description} (Auto-generated)`,
      lines: template.lines.map((line) => ({
        lineNumber: line.lineNumber,
        accountId: line.accountId,
        description: line.description,
        // Decimals are read back as text; create() adds them up.
        debitAmount: Number(line.debitAmount),
        creditAmount: Number(line.creditAmount),
        costCenter: line.costCenter,
        department: line.department,
        project: line.project,
        location: line.location,
      })),
    };

    return this.create(newEntry as any);
  }

  private async lockStatus(
    manager: EntityManager,
    id: string,
    expected: JournalStatus,
    action: string,
  ): Promise<JournalEntry> {
    const current = await manager.findOne(JournalEntry, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!current) {
      throw new NotFoundException(`Journal Entry with ID ${id} not found`);
    }
    if (current.status !== expected) {
      throw new BadRequestException(`Cannot ${action} a journal entry in status ${current.status}`);
    }
    return current;
  }

  private generateJournalNumber(manager: EntityManager): Promise<string> {
    const year = new Date().getFullYear();
    return nextSequentialNumber(manager, JournalEntry, 'journalNumber', {
      prefix: `JE-${year}-`,
      width: 6,
    });
  }

  private generateTransactionNumber(manager: EntityManager): Promise<string> {
    const year = new Date().getFullYear();
    return nextSequentialNumber(manager, GeneralLedger, 'transactionNumber', {
      prefix: `TXN-${year}-`,
      width: 8,
    });
  }

  private mapToResponseDto(
    journalEntry: JournalEntry,
    accounts: Map<string, Pick<ChartOfAccounts, 'accountCode' | 'accountName'>> = new Map(),
  ): JournalEntryResponseDto {
    return {
      id: journalEntry.id,
      journalNumber: journalEntry.journalNumber,
      journalType: journalEntry.journalType,
      periodId: journalEntry.periodId,
      journalDate: journalEntry.journalDate,
      postingDate: journalEntry.postingDate,
      description: journalEntry.description,
      referenceNumber: journalEntry.referenceNumber,
      status: journalEntry.status,
      voucherType: voucherTypeOf(journalEntry),
      voucherNature: journalEntry.voucherNature,
      chequeNumber: journalEntry.chequeNumber,
      chequeDate: journalEntry.chequeDate,
      totalDebit: journalEntry.totalDebit,
      totalCredit: journalEntry.totalCredit,
      isBalanced: journalEntry.isBalanced,
      isRecurring: journalEntry.isRecurring,
      recurrencePattern: journalEntry.recurrencePattern,
      recurrenceStartDate: journalEntry.recurrenceStartDate,
      recurrenceEndDate: journalEntry.recurrenceEndDate,
      recurrenceCount: journalEntry.recurrenceCount,
      nextRecurrenceDate: journalEntry.nextRecurrenceDate,
      isTemplate: journalEntry.isTemplate,
      templateName: journalEntry.templateName,
      submittedBy: journalEntry.submittedBy,
      submittedAt: journalEntry.submittedAt,
      approvedBy: journalEntry.approvedBy,
      approvedAt: journalEntry.approvedAt,
      postedBy: journalEntry.postedBy,
      postedAt: journalEntry.postedAt,
      isReversed: journalEntry.isReversed,
      reversedBy: journalEntry.reversedBy,
      reversedAt: journalEntry.reversedAt,
      reversalJournalId: journalEntry.reversalJournalId,
      notes: journalEntry.notes,
      createdBy: journalEntry.createdBy,
      updatedBy: journalEntry.updatedBy,
      createdAt: journalEntry.createdAt,
      updatedAt: journalEntry.updatedAt,
      lines: journalEntry.lines
        ? journalEntry.lines.map((line) => ({
            id: line.id,
            journalEntryId: line.journalEntryId,
            lineNumber: line.lineNumber,
            accountId: line.accountId,
            accountCode: accounts.get(line.accountId)?.accountCode ?? null,
            accountName: accounts.get(line.accountId)?.accountName ?? null,
            description: line.description,
            debitAmount: line.debitAmount,
            creditAmount: line.creditAmount,
            costCenter: line.costCenter,
            department: line.department,
            project: line.project,
            location: line.location,
            partyId: line.partyId,
            partyName: line.partyName,
            partyType: line.partyType,
            generalLedgerId: line.generalLedgerId,
            createdAt: line.createdAt,
            updatedAt: line.updatedAt,
          }))
        : [],
    };
  }
}
