import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../data/default-chart-of-accounts.data';
import { ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { PostingAccount } from './posting-account.entity';
import { DEFAULT_POSTING_ACCOUNT_CODES, PostingKey } from './posting-keys';

export interface PostingAccountView {
  postingKey: PostingKey;
  accountId: string | null;
  accountCode: string | null;
  accountName: string | null;
  /** true when the company picked the account; false when the standard code is used. */
  configured: boolean;
}

/** Which account each automatic posting uses, per company (GAP-14). */
@Injectable()
export class PostingAccountsService {
  constructor(
    @InjectRepository(PostingAccount)
    private readonly postingAccounts: Repository<PostingAccount>,
  ) {}

  /**
   * The account for `key` in the caller's company: the configured one, else the
   * standard chart's code. A company whose chart predates that account (GRNI,
   * purchase price variance, inventory adjustments) gets it added from the
   * standard chart the first time it is needed.
   */
  async resolve(manager: EntityManager, key: PostingKey): Promise<string> {
    const mapped = await manager.findOne(PostingAccount, { where: { postingKey: key } });
    if (mapped) {
      return mapped.accountId;
    }
    const code = DEFAULT_POSTING_ACCOUNT_CODES[key];
    const existing = await manager.findOne(ChartOfAccounts, { where: { accountCode: code } });
    if (existing) {
      if (!existing.allowPosting || !existing.isActive) {
        throw new BadRequestException(
          `Account ${code} (${existing.accountName}) for ${key} does not allow posting; choose another in posting accounts`,
        );
      }
      return existing.id;
    }
    const template = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.accountCode === code);
    if (!template) {
      throw new BadRequestException(`No account configured for ${key}`);
    }
    const parent = template.parentAccountCode
      ? await manager.findOne(ChartOfAccounts, {
          where: { accountCode: template.parentAccountCode },
        })
      : null;
    const created = await manager.save(
      manager.create(ChartOfAccounts, {
        accountCode: template.accountCode,
        accountName: template.accountName,
        accountType: template.accountType,
        accountSubType: template.accountSubType,
        normalBalance: template.normalBalance,
        description: template.description,
        parentAccountId: parent?.id,
        level: template.level,
        allowPosting: true,
        isSystemAccount: template.isSystemAccount,
        isActive: true,
        openingBalance: 0,
        currentBalance: 0,
      } as Partial<ChartOfAccounts>),
    );
    return created.id;
  }

  /** Every key with the account it posts to now. */
  async list(): Promise<PostingAccountView[]> {
    const manager = this.postingAccounts.manager;
    const mapped = new Map(
      (await this.postingAccounts.find()).map((m) => [m.postingKey, m.accountId]),
    );
    const out: PostingAccountView[] = [];
    for (const key of Object.values(PostingKey)) {
      const accountId = mapped.get(key);
      const account = accountId
        ? await manager.findOne(ChartOfAccounts, { where: { id: accountId } })
        : await manager.findOne(ChartOfAccounts, {
            where: { accountCode: DEFAULT_POSTING_ACCOUNT_CODES[key] },
          });
      out.push({
        postingKey: key,
        accountId: account?.id ?? null,
        accountCode: account?.accountCode ?? null,
        accountName: account?.accountName ?? null,
        configured: Boolean(accountId),
      });
    }
    return out;
  }

  /** Points `key` at one of the company's postable accounts. */
  async set(key: string, accountId: string): Promise<PostingAccountView[]> {
    if (!(Object.values(PostingKey) as string[]).includes(key)) {
      throw new BadRequestException(`Unknown posting key ${key}`);
    }
    const account = await this.postingAccounts.manager.findOne(ChartOfAccounts, {
      where: { id: accountId },
    });
    if (!account) {
      throw new BadRequestException('Account not found');
    }
    if (!account.allowPosting || !account.isActive) {
      throw new BadRequestException(`Account ${account.accountCode} does not allow posting`);
    }
    const existing = await this.postingAccounts.findOne({ where: { postingKey: key } });
    await this.postingAccounts.save(
      existing
        ? { ...existing, accountId }
        : this.postingAccounts.create({ postingKey: key, accountId }),
    );
    return this.list();
  }
}
