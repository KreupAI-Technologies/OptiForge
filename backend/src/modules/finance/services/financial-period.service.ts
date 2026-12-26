import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Between,
  DataSource,
  EntityManager,
  In,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  MoreThanOrEqual,
} from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  FinancialPeriod,
  FinancialYear,
  PeriodStatus,
  PeriodType,
} from '../entities/financial-period.entity';
import { GeneralLedger } from '../entities/general-ledger.entity';
import { JournalEntry, JournalStatus } from '../entities/journal-entry.entity';
import { PeriodCloseStep } from '../entities/period-close-step.entity';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const day = (d: Date | string) => String(d instanceof Date ? d.toISOString() : d).slice(0, 10);

/**
 * Accounting period control (GAP-23). A period is Open (postings allowed),
 * Closed (no postings; can be reopened with a reason) or Locked (final, for
 * audited periods). Periods close in order, and only once every journal
 * dated in them is posted or rejected. LedgerPostingService and manual
 * journal posting both refuse a date whose period is not open.
 */
@Injectable()
export class FinancialPeriodService {
  constructor(private readonly dataSource: DataSource) {}

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  private async period(manager: EntityManager, id: string): Promise<FinancialPeriod> {
    const p = await manager.findOne(FinancialPeriod, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!p) throw new NotFoundException(`Financial period ${id} not found`);
    return p;
  }

  /** Journals dated in the period that are not final yet. */
  private async openJournals(manager: EntityManager, p: FinancialPeriod): Promise<JournalEntry[]> {
    return manager.find(JournalEntry, {
      where: {
        postingDate: Between(day(p.startDate) as any, day(p.endDate) as any),
        status: In([JournalStatus.DRAFT, JournalStatus.PENDING_APPROVAL, JournalStatus.APPROVED]),
      },
    });
  }

  /** Tick or untick one close-checklist task; who and when come from the session. */
  async setChecklistTask(id: string, index: number, completed: boolean): Promise<FinancialPeriod> {
    return this.dataSource.transaction(async (manager) => {
      const p = await this.period(manager, id);
      if (p.status !== PeriodStatus.OPEN) {
        throw new BadRequestException(`${p.periodName} is ${p.status.toLowerCase()}`);
      }
      const list = [...(p.closingChecklist ?? [])];
      if (!Number.isInteger(index) || index < 0 || index >= list.length) {
        throw new BadRequestException('No such checklist task');
      }
      list[index] = completed
        ? { ...list[index], completed: true, completedBy: this.actor(), completedAt: new Date() }
        : { taskName: list[index].taskName, completed: false };
      p.closingChecklist = list;
      p.updatedBy = this.actor();
      return manager.save(FinancialPeriod, p);
    });
  }

  async close(id: string, notes?: string): Promise<FinancialPeriod> {
    await this.dataSource.transaction(async (manager) => {
      const p = await this.period(manager, id);
      if (p.status !== PeriodStatus.OPEN) {
        throw new BadRequestException(`${p.periodName} is already ${p.status.toLowerCase()}`);
      }
      const earlierOpen = await manager.findOne(FinancialPeriod, {
        where: {
          financialYearId: p.financialYearId,
          periodType: p.periodType,
          status: PeriodStatus.OPEN,
          endDate: LessThan(day(p.startDate) as any),
        },
        order: { startDate: 'ASC' },
      });
      if (earlierOpen) {
        throw new BadRequestException(
          `Close ${earlierOpen.periodName} first: periods close in order`,
        );
      }
      const openTasks = (p.closingChecklist ?? []).filter((t) => !t.completed);
      if (openTasks.length) {
        throw new BadRequestException(
          `Finish the close checklist first: ${openTasks
            .slice(0, 5)
            .map((t) => t.taskName)
            .join(', ')}`,
        );
      }
      const pending = await this.openJournals(manager, p);
      if (pending.length) {
        throw new BadRequestException(
          `${pending.length} journal(s) dated in ${p.periodName} are not posted: ${pending
            .slice(0, 5)
            .map((j) => `${j.journalNumber} (${j.status})`)
            .join(', ')}`,
        );
      }
      const closeSteps = await manager.find(PeriodCloseStep, {
        where: { financialPeriodId: p.id },
      });
      if (!closeSteps.length) {
        throw new BadRequestException(
          `Work through the period-close checklist of ${p.periodName} first`,
        );
      }
      const openSteps = closeSteps.filter((s) => s.status !== 'completed');
      if (openSteps.length) {
        throw new BadRequestException(
          `Complete the period-close steps first: ${openSteps
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((s) => s.stepName)
            .join(', ')}`,
        );
      }
      await manager.update(
        FinancialPeriod,
        { id },
        {
          status: PeriodStatus.CLOSED,
          closedBy: this.actor(),
          closedAt: new Date(),
          isCurrent: false,
          updatedBy: this.actor(),
          ...(notes
            ? { description: [p.description, `Closed: ${notes}`].filter(Boolean).join('\n') }
            : {}),
        },
      );
    });
    return this.dataSource.getRepository(FinancialPeriod).findOneOrFail({ where: { id } });
  }

  /** Locks a closed period for good (after audit); it can no longer be reopened. */
  async lock(id: string): Promise<FinancialPeriod> {
    await this.dataSource.transaction(async (manager) => {
      const p = await this.period(manager, id);
      if (p.status !== PeriodStatus.CLOSED) {
        throw new BadRequestException(
          `Only a closed period can be locked (${p.periodName} is ${p.status.toLowerCase()})`,
        );
      }
      const earlierUnlocked = await manager.findOne(FinancialPeriod, {
        where: {
          financialYearId: p.financialYearId,
          periodType: p.periodType,
          status: In([PeriodStatus.OPEN, PeriodStatus.CLOSED]),
          endDate: LessThan(day(p.startDate) as any),
        },
      });
      if (earlierUnlocked) {
        throw new BadRequestException(
          `Lock ${earlierUnlocked.periodName} first: periods lock in order`,
        );
      }
      await manager.update(
        FinancialPeriod,
        { id },
        { status: PeriodStatus.LOCKED, updatedBy: this.actor() },
      );
    });
    return this.dataSource.getRepository(FinancialPeriod).findOneOrFail({ where: { id } });
  }

  /** Reopens a closed (not locked) period; the reason is kept on the period. */
  async reopen(id: string, reason: string): Promise<FinancialPeriod> {
    if (!reason?.trim()) {
      throw new BadRequestException('Give a reason for reopening the period');
    }
    await this.dataSource.transaction(async (manager) => {
      const p = await this.period(manager, id);
      if (p.status === PeriodStatus.LOCKED) {
        throw new BadRequestException(`${p.periodName} is locked and cannot be reopened`);
      }
      if (p.status !== PeriodStatus.CLOSED) {
        throw new BadRequestException(`${p.periodName} is not closed`);
      }
      const year = await manager.findOne(FinancialYear, { where: { id: p.financialYearId } });
      if (year && year.status !== PeriodStatus.OPEN) {
        throw new BadRequestException(
          `Financial year ${year.yearCode} is ${year.status.toLowerCase()}`,
        );
      }
      const laterLocked = await manager.findOne(FinancialPeriod, {
        where: {
          financialYearId: p.financialYearId,
          status: PeriodStatus.LOCKED,
          startDate: MoreThan(day(p.endDate) as any),
        },
      });
      if (laterLocked) {
        throw new BadRequestException(`A later period (${laterLocked.periodName}) is locked`);
      }
      await manager.update(
        FinancialPeriod,
        { id },
        {
          status: PeriodStatus.OPEN,
          openedBy: this.actor(),
          openedAt: new Date(),
          updatedBy: this.actor(),
          description: [
            p.description,
            `Reopened by ${this.actor()} on ${day(new Date())}: ${reason.trim()}`,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      );
    });
    return this.dataSource.getRepository(FinancialPeriod).findOneOrFail({ where: { id } });
  }

  /** Creates the twelve monthly periods of a financial year (those missing). */
  async generateMonthlyPeriods(yearId: string): Promise<FinancialPeriod[]> {
    return this.dataSource.transaction(async (manager) => {
      const year = await manager.findOne(FinancialYear, { where: { id: yearId } });
      if (!year) throw new NotFoundException(`Financial year ${yearId} not found`);
      const start = new Date(`${day(year.startDate)}T00:00:00Z`);
      const end = day(year.endDate);
      const created: FinancialPeriod[] = [];
      for (let n = 1; n <= 12; n++) {
        const from = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n - 1, 1));
        const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0));
        if (day(from) > end) break;
        const periodCode = `${year.yearCode}-P${String(n).padStart(2, '0')}`;
        if (await manager.findOne(FinancialPeriod, { where: { periodCode } })) continue;
        created.push(
          await manager.save(
            manager.create(FinancialPeriod, {
              financialYearId: year.id,
              periodCode,
              periodName: `${MONTHS[from.getUTCMonth()]} ${from.getUTCFullYear()}`,
              periodType: PeriodType.MONTH,
              periodNumber: n,
              startDate: day(from) as any,
              endDate: (day(to) > end ? end : day(to)) as any,
              status: PeriodStatus.OPEN,
              createdBy: this.actor(),
            }),
          ),
        );
      }
      return created;
    });
  }

  /** Closes a financial year once all its periods are closed or locked. */
  async closeYear(yearId: string): Promise<FinancialYear> {
    await this.dataSource.transaction(async (manager) => {
      const year = await manager.findOne(FinancialYear, {
        where: { id: yearId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!year) throw new NotFoundException(`Financial year ${yearId} not found`);
      if (year.status !== PeriodStatus.OPEN) {
        throw new BadRequestException(
          `Financial year ${year.yearCode} is already ${year.status.toLowerCase()}`,
        );
      }
      const open = await manager.count(FinancialPeriod, {
        where: { financialYearId: yearId, status: PeriodStatus.OPEN },
      });
      if (open > 0) {
        throw new BadRequestException(`${open} period(s) of ${year.yearCode} are still open`);
      }
      await manager.update(
        FinancialYear,
        { id: yearId },
        {
          status: PeriodStatus.CLOSED,
          closedBy: this.actor(),
          closedAt: new Date(),
          isCurrent: false,
          updatedBy: this.actor(),
        },
      );
    });
    return this.dataSource.getRepository(FinancialYear).findOneOrFail({ where: { id: yearId } });
  }

  /** A period with ledger lines or that is not open cannot be deleted. */
  async assertDeletable(id: string): Promise<void> {
    const p = await this.dataSource.getRepository(FinancialPeriod).findOne({ where: { id } });
    if (!p) throw new NotFoundException(`Financial period ${id} not found`);
    if (p.status !== PeriodStatus.OPEN) {
      throw new BadRequestException(
        `${p.periodName} is ${p.status.toLowerCase()} and cannot be deleted`,
      );
    }
    const lines = await this.dataSource
      .getRepository(GeneralLedger)
      .count({ where: { periodId: id } });
    if (lines > 0) {
      throw new BadRequestException(`${p.periodName} has ledger postings and cannot be deleted`);
    }
  }
}

/**
 * Refuses a posting dated in a closed or locked period. Used by manual
 * journal posting; LedgerPostingService also requires a period to exist.
 */
export async function assertPostingPeriodOpen(
  manager: EntityManager,
  date: Date | string,
): Promise<void> {
  const d = day(date);
  const periods = await manager.find(FinancialPeriod, {
    where: { startDate: LessThanOrEqual(d as any), endDate: MoreThanOrEqual(d as any) },
  });
  const blocked = periods.find((p) => p.status !== PeriodStatus.OPEN);
  if (blocked) {
    throw new BadRequestException(
      `Accounting period ${blocked.periodName} is ${blocked.status.toLowerCase()}; nothing can be posted on ${d}`,
    );
  }
}

/** The accounting period `date` falls in: the month when the calendar has months, else the shortest period. */
export async function periodForDate(
  manager: EntityManager,
  date: Date | string,
): Promise<FinancialPeriod> {
  const d = day(date);
  const periods = await manager.find(FinancialPeriod, {
    where: { startDate: LessThanOrEqual(d as any), endDate: MoreThanOrEqual(d as any) },
  });
  const period =
    periods.find((p) => p.periodType === PeriodType.MONTH) ??
    periods.sort((a, b) => +new Date(a.endDate) - +new Date(b.endDate))[0];
  if (!period) {
    throw new BadRequestException(
      `No accounting period covers ${d}; set up the financial year first`,
    );
  }
  return period;
}
