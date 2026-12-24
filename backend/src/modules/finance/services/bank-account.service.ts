import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CreateBankAccountDto, UpdateBankAccountDto } from '../dto';
import { AccountStatus, BankAccount } from '../entities/bank-account.entity';
import {
  BankReconciliation,
  BankStatement,
  ReconciliationStatus,
} from '../entities/bank-reconciliation.entity';
import { AccountType, ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';
import { Payment } from '../entities/payment.entity';
import { companyCurrency } from '../../../common/tenancy';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export interface BankAccountView extends BankAccount {
  /** Balance of the linked ledger account (posted lines only), or null when unlinked. */
  bookBalance: number | null;
  glAccountCode: string | null;
  glAccountName: string | null;
  unreconciledStatementLines: number;
  openReconciliationId: string | null;
}

/**
 * The company's bank accounts (finance `bank_accounts`, the table payments
 * and the ledger use). The book balance is read from the linked ledger
 * account, never typed in.
 */
@Injectable()
export class BankAccountService {
  constructor(
    @InjectRepository(BankAccount)
    private readonly repo: Repository<BankAccount>,
    private readonly dataSource: DataSource,
  ) {}

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  async findAll(status?: string): Promise<BankAccountView[]> {
    const rows = await this.repo.find({
      where: status ? { status: status as AccountStatus } : {},
      order: { isDefault: 'DESC', accountName: 'ASC' },
    });
    return Promise.all(rows.map((r) => this.view(r)));
  }

  async findOne(id: string): Promise<BankAccountView> {
    return this.view(await this.get(id));
  }

  private async get(id: string): Promise<BankAccount> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException(`Bank account ${id} not found`);
    }
    return row;
  }

  /** Posted balance of a ledger account up to a date (inclusive). */
  async ledgerBalance(glAccountId: string, upTo?: string): Promise<number> {
    const qb = this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('gl')
      .select('COALESCE(SUM(gl.debitAmount - gl.creditAmount), 0)', 'balance')
      .where('gl.accountId = :glAccountId', { glAccountId })
      .andWhere('gl.status = :posted', { posted: EntryStatus.POSTED });
    if (upTo) {
      qb.andWhere('gl.postingDate <= :upTo', { upTo });
    }
    const raw = await qb.getRawOne();
    return round2(Number(raw?.balance ?? 0));
  }

  private async view(row: BankAccount): Promise<BankAccountView> {
    const gl = row.glAccountId
      ? await this.dataSource
          .getRepository(ChartOfAccounts)
          .findOne({ where: { id: row.glAccountId } })
      : null;
    const unreconciledStatementLines = await this.dataSource
      .getRepository(BankStatement)
      .count({ where: { bankAccountId: row.id, isMatched: false } });
    const open = await this.dataSource.getRepository(BankReconciliation).findOne({
      where: { bankAccountId: row.id, status: ReconciliationStatus.IN_PROGRESS },
    });
    return {
      ...row,
      bookBalance: row.glAccountId ? await this.ledgerBalance(row.glAccountId) : null,
      glAccountCode: gl?.accountCode ?? null,
      glAccountName: gl?.accountName ?? null,
      unreconciledStatementLines,
      openReconciliationId: open?.id ?? null,
    };
  }

  /** The ledger account must be an active asset account that takes postings. */
  private async assertLedgerAccount(glAccountId: string, exceptBankId?: string): Promise<void> {
    const gl = await this.dataSource
      .getRepository(ChartOfAccounts)
      .findOne({ where: { id: glAccountId } });
    if (!gl) {
      throw new BadRequestException('Ledger account not found');
    }
    if (gl.accountType !== AccountType.ASSET) {
      throw new BadRequestException(`${gl.accountCode} ${gl.accountName} is not an asset account`);
    }
    if (!gl.isActive || gl.allowPosting === false) {
      throw new BadRequestException(`${gl.accountCode} ${gl.accountName} does not accept postings`);
    }
    const other = await this.repo.findOne({
      where: exceptBankId ? { glAccountId, id: Not(exceptBankId) } : { glAccountId },
    });
    if (other) {
      throw new ConflictException(
        `Ledger account ${gl.accountCode} is already linked to bank account ${other.accountName}`,
      );
    }
  }

  async create(dto: CreateBankAccountDto): Promise<BankAccountView> {
    if (await this.repo.findOne({ where: { accountCode: dto.accountCode } })) {
      throw new ConflictException(`Bank account code ${dto.accountCode} is already used`);
    }
    if (dto.glAccountId) {
      await this.assertLedgerAccount(dto.glAccountId);
    }
    const isFirst = (await this.repo.count()) === 0;
    const isDefault = dto.isDefault ?? isFirst;
    const saved = await this.dataSource.transaction(async (manager) => {
      if (isDefault) {
        await manager.update(BankAccount, { isDefault: true }, { isDefault: false });
      }
      return manager.save(
        manager.create(BankAccount, {
          ...dto,
          currency: (dto.currency ?? companyCurrency()).toUpperCase(),
          openingBalance: dto.openingBalance ?? 0,
          currentBalance: dto.openingBalance ?? 0,
          status: AccountStatus.ACTIVE,
          isDefault,
          createdBy: this.actor(),
          updatedBy: this.actor(),
        }),
      );
    });
    return this.findOne(saved.id);
  }

  async update(id: string, dto: UpdateBankAccountDto): Promise<BankAccountView> {
    const row = await this.get(id);
    if (dto.accountCode && dto.accountCode !== row.accountCode) {
      if (await this.repo.findOne({ where: { accountCode: dto.accountCode } })) {
        throw new ConflictException(`Bank account code ${dto.accountCode} is already used`);
      }
    }
    if (dto.glAccountId !== undefined && dto.glAccountId !== row.glAccountId) {
      const reconciled = await this.dataSource
        .getRepository(BankReconciliation)
        .count({ where: { bankAccountId: id } });
      if (reconciled > 0 && row.glAccountId) {
        throw new BadRequestException(
          'The ledger account cannot change once the account has been reconciled',
        );
      }
      if (dto.glAccountId) {
        await this.assertLedgerAccount(dto.glAccountId, id);
      }
    }
    if (dto.status && dto.status !== row.status && dto.status === AccountStatus.CLOSED) {
      const open = await this.dataSource.getRepository(BankReconciliation).count({
        where: { bankAccountId: id, status: ReconciliationStatus.IN_PROGRESS },
      });
      if (open > 0) {
        throw new BadRequestException(
          'Finish or cancel the open reconciliation before closing the account',
        );
      }
    }
    await this.dataSource.transaction(async (manager) => {
      if (dto.isDefault) {
        await manager.update(BankAccount, { isDefault: true, id: Not(id) }, { isDefault: false });
      }
      const { openingBalance, ...rest } = dto;
      await manager.update(
        BankAccount,
        { id },
        {
          ...rest,
          ...(rest.currency ? { currency: rest.currency.toUpperCase() } : {}),
          // The opening balance is history: only editable before any activity.
          ...(openingBalance !== undefined && !(await this.hasActivity(id))
            ? { openingBalance }
            : {}),
          updatedBy: this.actor(),
        },
      );
    });
    return this.findOne(id);
  }

  private async hasActivity(id: string): Promise<boolean> {
    const payments = await this.dataSource
      .getRepository(Payment)
      .count({ where: { bankAccountId: id } });
    const lines = await this.dataSource
      .getRepository(BankStatement)
      .count({ where: { bankAccountId: id } });
    return payments + lines > 0;
  }

  /** Only an unused account can be deleted; one with history is closed instead. */
  async remove(id: string): Promise<void> {
    await this.get(id);
    if (await this.hasActivity(id)) {
      throw new BadRequestException(
        'This bank account has payments or statement lines; set its status to Closed instead',
      );
    }
    const recs = await this.dataSource
      .getRepository(BankReconciliation)
      .count({ where: { bankAccountId: id } });
    if (recs > 0) {
      throw new BadRequestException(
        'This bank account has reconciliations; set its status to Closed instead',
      );
    }
    await this.repo.delete({ id });
  }
}
