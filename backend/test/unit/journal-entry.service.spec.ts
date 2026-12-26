import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import {
  JournalEntry,
  JournalEntryLine,
  JournalStatus,
} from '../../src/modules/finance/entities/journal-entry.entity';
import { GeneralLedger } from '../../src/modules/finance/entities/general-ledger.entity';
import { createMockRepository } from '../utils/test-setup';

/**
 * Journal entries are the one path every posting to the general ledger goes
 * through, so the invariants here (balanced lines, the draft → pending →
 * approved → posted lifecycle, immutable posted entries, reversal flips
 * debit and credit) are money-critical.
 */
import { FinancialPeriod } from '../../src/modules/finance/entities/financial-period.entity';

describe('JournalEntryService', () => {
  let service: JournalEntryService;
  let jeRepo: jest.Mocked<Repository<JournalEntry>>;
  let glRepo: jest.Mocked<Repository<GeneralLedger>>;
  let manager: {
    create: jest.Mock;
    save: jest.Mock;
    delete: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    query: jest.Mock;
    connection: { getMetadata: () => any };
  };
  let dataSource: { manager: unknown; transaction: jest.Mock; getRepository: jest.Mock };

  const line = (n: number, accountId: string, debit: number, credit: number) =>
    ({
      lineNumber: n,
      accountId,
      description: `line ${n}`,
      debitAmount: debit,
      creditAmount: credit,
    }) as any;

  const entry = (overrides: Partial<JournalEntry> = {}): JournalEntry =>
    ({
      id: 'je-1',
      journalNumber: 'JE-2026-000001',
      periodId: 'p-1',
      journalDate: new Date('2026-01-10'),
      postingDate: new Date('2026-01-10'),
      description: 'Rent',
      status: JournalStatus.DRAFT,
      totalDebit: 100,
      totalCredit: 100,
      isBalanced: true,
      lines: [line(1, 'rent-expense', 100, 0), line(2, 'cash', 0, 100)],
      ...overrides,
    }) as JournalEntry;

  beforeEach(async () => {
    jeRepo = createMockRepository<JournalEntry>();
    glRepo = createMockRepository<GeneralLedger>();
    let saveSeq = 0;
    manager = {
      create: jest.fn((_e: any, data: any) => ({ ...data })),
      save: jest.fn(async (_e: any, data: any) =>
        Array.isArray(data) ? data : { id: data.id ?? `saved-${++saveSeq}`, ...data },
      ),
      delete: jest.fn(),
      // Row reads inside the transaction see the same rows as the repository.
      findOne: jest.fn((_e: any, opts: any) => jeRepo.findOne(opts)),
      // Lines are re-read inside the transaction: hand back the entry's own.
      find: jest.fn(async (e: any, opts: any) =>
        e === JournalEntryLine
          ? (((await jeRepo.findOne({ where: { id: opts?.where?.journalEntryId } } as any)) as any)
              ?.lines ?? [])
          : e === FinancialPeriod
            ? [{ id: 'p-now', periodType: 'Month', status: 'Open', endDate: '2099-12-31' }]
            : [],
      ),
      // Locked numbering (nextSequentialNumber): advisory lock, then MAX(tail).
      query: jest.fn(async () => [{ max: null }]),
      connection: {
        getMetadata: () => ({
          name: 'Entity',
          tablePath: 'table',
          tableName: 'table',
          findColumnWithPropertyName: (p: string) => ({ databaseName: p }),
        }),
      },
    };
    dataSource = {
      manager,
      transaction: jest.fn(async (cb: any) => cb(manager)),
      getRepository: jest.fn(() => ({
        find: jest.fn(async () => [{ id: 'acc-cash', accountCode: '1100', accountName: 'Cash' }]),
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JournalEntryService,
        { provide: getRepositoryToken(JournalEntry), useValue: jeRepo },
        {
          provide: getRepositoryToken(JournalEntryLine),
          useValue: createMockRepository<JournalEntryLine>(),
        },
        { provide: getRepositoryToken(GeneralLedger), useValue: glRepo },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    service = module.get(JournalEntryService);
    jeRepo.count.mockResolvedValue(0);
    glRepo.count.mockResolvedValue(0);
  });

  describe('create', () => {
    it('rejects an unbalanced entry before opening a transaction', async () => {
      await expect(
        service.create({ lines: [line(1, 'a', 100, 0), line(2, 'b', 0, 90)] } as any),
      ).rejects.toThrow(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('saves a balanced entry as a draft with its totals and lines', async () => {
      jeRepo.findOne.mockResolvedValue(entry({ id: 'saved-1' }));

      const result = await service.create({
        description: 'Rent',
        lines: [line(1, 'rent-expense', 100, 0), line(2, 'cash', 0, 100)],
      } as any);

      expect(manager.create).toHaveBeenCalledWith(
        JournalEntry,
        expect.objectContaining({
          totalDebit: 100,
          totalCredit: 100,
          isBalanced: true,
          status: JournalStatus.DRAFT,
          journalNumber: expect.stringMatching(/^JE-\d{4}-000001$/),
        }),
      );
      const savedLines = manager.save.mock.calls.find(([e]) => e === JournalEntryLine)[1];
      expect(savedLines).toHaveLength(2);
      expect(savedLines.every((l: any) => l.journalEntryId === 'saved-1')).toBe(true);
      expect(result.lines).toHaveLength(2);
    });

    it('tolerates rounding differences up to one cent', async () => {
      jeRepo.findOne.mockResolvedValue(entry());
      await expect(
        service.create({ lines: [line(1, 'a', 33.335, 0), line(2, 'b', 0, 33.33)] } as any),
      ).resolves.toBeDefined();
    });
  });

  describe('findAll', () => {
    it('applies every supplied filter and loads each entry', async () => {
      const qb: any = jeRepo.createQueryBuilder();
      qb.addOrderBy = jest.fn().mockReturnThis();
      qb.getMany.mockResolvedValue([{ id: 'je-1' }]);
      jeRepo.createQueryBuilder.mockReturnValue(qb);
      jeRepo.findOne.mockResolvedValue(entry());

      const result = await service.findAll({
        status: 'Draft',
        journalType: 'General',
        periodId: 'p-1',
        startDate: '2026-01-01',
        endDate: '2026-01-31',
      });

      expect(qb.andWhere).toHaveBeenCalledTimes(6);
      expect(qb.andWhere).toHaveBeenCalledWith('journalEntry.isTemplate IS NOT TRUE');
      expect(result).toHaveLength(1);
    });

    it('lists templates and recurring entries', async () => {
      jeRepo.find.mockResolvedValue([{ id: 'je-1' } as any]);
      jeRepo.findOne.mockResolvedValue(entry());
      expect(await service.getTemplates()).toHaveLength(1);
      expect(await service.getRecurring()).toHaveLength(1);
    });
  });

  describe('findOne', () => {
    it('throws NotFound for an unknown id', async () => {
      jeRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('nope')).rejects.toThrow(NotFoundException);
    });

    it('maps an entry without lines to an empty line list', async () => {
      jeRepo.findOne.mockResolvedValue(entry({ lines: undefined }));
      expect((await service.findOne('je-1')).lines).toEqual([]);
    });
  });

  describe('update', () => {
    it('refuses to change a posted entry', async () => {
      jeRepo.findOne.mockResolvedValue(entry({ status: JournalStatus.POSTED }));
      await expect(service.update('je-1', { description: 'x' } as any)).rejects.toThrow(
        'Cannot update posted journal entry',
      );
    });

    it('refuses unbalanced replacement lines', async () => {
      jeRepo.findOne.mockResolvedValue(entry());
      await expect(service.update('je-1', { lines: [line(1, 'a', 50, 0)] } as any)).rejects.toThrow(
        'Journal entry is not balanced',
      );
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it('replaces the lines and recomputes totals', async () => {
      jeRepo.findOne.mockResolvedValue(entry());
      await service.update('je-1', {
        lines: [line(1, 'a', 250, 0), line(2, 'b', 0, 250)],
      } as any);
      expect(manager.delete).toHaveBeenCalledWith(JournalEntryLine, { journalEntryId: 'je-1' });
      const savedEntry = manager.save.mock.calls.find(([e]) => e === JournalEntry)[1];
      expect(savedEntry.totalDebit).toBe(250);
      expect(savedEntry.totalCredit).toBe(250);
    });

    it('throws NotFound for an unknown id', async () => {
      jeRepo.findOne.mockResolvedValue(null);
      await expect(service.update('nope', {} as any)).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('refuses to delete a posted entry', async () => {
      jeRepo.findOne.mockResolvedValue(entry({ status: JournalStatus.POSTED }));
      await expect(service.remove('je-1')).rejects.toThrow('Cannot delete posted journal entry');
    });

    it('deletes lines and header of a draft', async () => {
      jeRepo.findOne.mockResolvedValue(entry());
      await service.remove('je-1');
      expect(manager.delete).toHaveBeenCalledWith(JournalEntryLine, { journalEntryId: 'je-1' });
      expect(manager.delete).toHaveBeenCalledWith(JournalEntry, { id: 'je-1' });
    });

    it('throws NotFound for an unknown id', async () => {
      jeRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('nope')).rejects.toThrow(NotFoundException);
    });
  });

  describe('approval lifecycle', () => {
    it('submits a balanced draft for approval', async () => {
      const je = entry();
      jeRepo.findOne.mockResolvedValue(je);
      await service.submit('je-1');
      expect(je.status).toBe(JournalStatus.PENDING_APPROVAL);
      expect(je.submittedAt).toBeInstanceOf(Date);
    });

    it('will not submit a non-draft or unbalanced entry', async () => {
      jeRepo.findOne.mockResolvedValueOnce(entry({ status: JournalStatus.APPROVED }));
      await expect(service.submit('je-1')).rejects.toThrow('Can only submit draft');
      jeRepo.findOne.mockResolvedValueOnce(entry({ isBalanced: false }));
      await expect(service.submit('je-1')).rejects.toThrow('unbalanced');
      jeRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.submit('je-1')).rejects.toThrow(NotFoundException);
    });

    it('approves only entries pending approval', async () => {
      const je = entry({ status: JournalStatus.PENDING_APPROVAL });
      jeRepo.findOne.mockResolvedValue(je);
      await service.approve('je-1', 'controller');
      expect(je.status).toBe(JournalStatus.APPROVED);
      expect(je.approvedBy).toBe('controller');

      jeRepo.findOne.mockResolvedValue(entry());
      await expect(service.approve('je-1', 'controller')).rejects.toThrow(BadRequestException);
      jeRepo.findOne.mockResolvedValue(null);
      await expect(service.approve('je-1', 'controller')).rejects.toThrow(NotFoundException);
    });

    it('rejects only entries pending approval and records the reason', async () => {
      const je = entry({ status: JournalStatus.PENDING_APPROVAL });
      jeRepo.findOne.mockResolvedValue(je);
      await service.reject('je-1', 'controller', 'wrong account');
      expect(je.status).toBe(JournalStatus.REJECTED);
      expect(je.rejectionReason).toBe('wrong account');

      jeRepo.findOne.mockResolvedValue(entry());
      await expect(service.reject('je-1', 'c', 'r')).rejects.toThrow(BadRequestException);
      jeRepo.findOne.mockResolvedValue(null);
      await expect(service.reject('je-1', 'c', 'r')).rejects.toThrow(NotFoundException);
    });
  });

  describe('post', () => {
    it('writes one ledger row per line with the net amount and marks the entry posted', async () => {
      const je = entry({ status: JournalStatus.APPROVED });
      jeRepo.findOne.mockResolvedValue(je);

      await service.post('je-1', 'accountant');

      const glRows = manager.create.mock.calls
        .filter(([e]) => e === GeneralLedger)
        .map(([, d]) => d);
      expect(glRows).toHaveLength(2);
      expect(glRows[0]).toMatchObject({
        accountId: 'rent-expense',
        debitAmount: 100,
        netAmount: 100,
      });
      expect(glRows[1]).toMatchObject({ accountId: 'cash', creditAmount: 100, netAmount: -100 });
      expect(je.status).toBe(JournalStatus.POSTED);
      expect(je.postedBy).toBe('accountant');
      expect(je.lines.every((l) => l.generalLedgerId)).toBe(true);
    });

    it('refuses to post twice or to post an unapproved entry', async () => {
      jeRepo.findOne.mockResolvedValueOnce(entry({ status: JournalStatus.POSTED }));
      await expect(service.post('je-1', 'a')).rejects.toThrow(
        'Cannot post a journal entry in status Posted',
      );
      jeRepo.findOne.mockResolvedValueOnce(entry({ status: JournalStatus.DRAFT }));
      await expect(service.post('je-1', 'a')).rejects.toThrow(
        'Cannot post a journal entry in status Draft',
      );
      jeRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.post('je-1', 'a')).rejects.toThrow(NotFoundException);
    });
  });

  describe('reverse', () => {
    it('creates a reversing entry with debit and credit flipped and marks the original', async () => {
      const original = entry({ status: JournalStatus.POSTED });
      jeRepo.findOne.mockImplementation(async ({ where }: any) =>
        where.id === 'je-1' ? original : entry({ id: where.id, status: JournalStatus.APPROVED }),
      );

      await service.reverse('je-1', {
        reversedBy: 'controller',
        reversalDate: '2026-02-01',
        reason: 'dup',
      });

      const reversalLines = manager.create.mock.calls
        .filter(([e, d]) => e === JournalEntryLine && d.description?.startsWith('Reversal:'))
        .map(([, d]) => d);
      expect(reversalLines).toEqual([
        expect.objectContaining({ accountId: 'rent-expense', debitAmount: 0, creditAmount: 100 }),
        expect.objectContaining({ accountId: 'cash', debitAmount: 100, creditAmount: 0 }),
      ]);
      // Filed in the period of the reversal date, not the original's.
      expect(manager.create).toHaveBeenCalledWith(
        JournalEntry,
        expect.objectContaining({ periodId: 'p-now' }),
      );
      expect(original.isReversed).toBe(true);
      expect(original.reversedBy).toBe('controller');
      expect(original.reversalJournalId).toBeDefined();
    });

    it('only reverses posted, not-yet-reversed entries', async () => {
      jeRepo.findOne.mockResolvedValueOnce(entry());
      await expect(
        service.reverse('je-1', { reversedBy: 'a', reversalDate: '2026-02-01' }),
      ).rejects.toThrow('Can only reverse posted');
      jeRepo.findOne.mockResolvedValueOnce(
        entry({ status: JournalStatus.POSTED, isReversed: true }),
      );
      await expect(
        service.reverse('je-1', { reversedBy: 'a', reversalDate: '2026-02-01' }),
      ).rejects.toThrow('already reversed');
      jeRepo.findOne.mockResolvedValueOnce(null);
      await expect(
        service.reverse('je-1', { reversedBy: 'a', reversalDate: '2026-02-01' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('generateRecurring', () => {
    it('creates a new draft from a recurring template', async () => {
      jeRepo.findOne.mockResolvedValue(entry({ isRecurring: true }));
      await service.generateRecurring('je-1');
      expect(manager.create).toHaveBeenCalledWith(
        JournalEntry,
        expect.objectContaining({
          description: 'Rent (Auto-generated)',
          status: JournalStatus.DRAFT,
        }),
      );
    });

    it('refuses a non-recurring or unknown entry', async () => {
      jeRepo.findOne.mockResolvedValueOnce(entry({ isRecurring: false }));
      await expect(service.generateRecurring('je-1')).rejects.toThrow('not recurring');
      jeRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.generateRecurring('je-1')).rejects.toThrow(NotFoundException);
    });
  });
});
