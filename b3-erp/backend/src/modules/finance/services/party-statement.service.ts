import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { GeneralLedger } from '../entities/general-ledger.entity';
import { PostingAccountsService } from '../posting/posting-accounts.service';
import { PostingKey } from '../posting/posting-keys';
import { PaymentReminderService } from './payment-reminder.service';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface StatementLine {
  date: string;
  reference: string;
  type: string;
  description: string;
  /** Raises what the customer owes (invoices); for a vendor, what we owe. */
  debit: number;
  credit: number;
  balance: number;
}

export interface PartyStatement {
  partyId: string;
  partyName: string;
  side: 'Customer' | 'Vendor';
  from: string;
  to: string;
  openingBalance: number;
  lines: StatementLine[];
  closingBalance: number;
}

/**
 * Statement of account for a customer (receivable) or vendor (payable),
 * read from the posted ledger: opening balance, every posted invoice, note,
 * receipt, payment and reversal in the period, and the running balance.
 */
@Injectable()
export class PartyStatementService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly accounts: PostingAccountsService,
    private readonly reminders: PaymentReminderService,
  ) {}

  async statement(
    partyId: string,
    opts: { from?: string; to?: string; side?: 'Customer' | 'Vendor' } = {},
  ): Promise<PartyStatement> {
    const side = opts.side === 'Vendor' ? 'Vendor' : 'Customer';
    const to = opts.to || new Date().toISOString().slice(0, 10);
    const from = opts.from || `${to.slice(0, 7)}-01`;
    if (!DAY.test(from) || !DAY.test(to) || from > to) {
      throw new BadRequestException('Give the period as from <= to, both YYYY-MM-DD');
    }
    const accountId = await this.accounts.resolve(
      this.dataSource.manager,
      side === 'Customer' ? PostingKey.ACCOUNTS_RECEIVABLE : PostingKey.ACCOUNTS_PAYABLE,
    );
    // A receivable grows with debits; a payable with credits.
    const sign = side === 'Customer' ? 1 : -1;
    const repo = this.dataSource.getRepository(GeneralLedger);
    const opening = await repo
      .createQueryBuilder('g')
      .select('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
      .where('g.accountId = :accountId', { accountId })
      .andWhere('g.partyId = :partyId', { partyId })
      .andWhere('g.postingDate < :from', { from })
      .getRawOne<{ net: string }>();
    const rows = await repo
      .createQueryBuilder('g')
      .where('g.accountId = :accountId', { accountId })
      .andWhere('g.partyId = :partyId', { partyId })
      .andWhere('g.postingDate >= :from', { from })
      .andWhere('g.postingDate <= :to', { to })
      .orderBy('g.postingDate', 'ASC')
      .addOrderBy('g.createdAt', 'ASC')
      .getMany();
    let balance = round2(sign * Number(opening?.net ?? 0));
    const openingBalance = balance;
    const lines = rows.map((g) => {
      const debit = round2(Number(g.debitAmount));
      const credit = round2(Number(g.creditAmount));
      balance = round2(balance + sign * (debit - credit));
      return {
        date: String(g.postingDate).slice(0, 10),
        reference: g.referenceNumber,
        type: g.referenceType,
        description: g.description,
        debit: side === 'Customer' ? debit : credit,
        credit: side === 'Customer' ? credit : debit,
        balance,
      };
    });
    const partyName = rows.find((r) => r.partyName)?.partyName ?? '';
    return { partyId, partyName, side, from, to, openingBalance, lines, closingBalance: balance };
  }

  /** Emails the statement as a plain table, one message per recipient. */
  async send(
    partyId: string,
    body: {
      to: string[];
      from?: string;
      toDate?: string;
      side?: 'Customer' | 'Vendor';
      subject?: string;
      message?: string;
    },
  ): Promise<{ queued: number; statement: PartyStatement }> {
    const recipients = (body?.to ?? []).map((e) => String(e).trim()).filter(Boolean);
    if (!recipients.length) {
      throw new BadRequestException('Give at least one recipient email');
    }
    const bad = recipients.filter((e) => !EMAIL.test(e));
    if (bad.length) {
      throw new BadRequestException(`Not an email address: ${bad.join(', ')}`);
    }
    const st = await this.statement(partyId, { from: body.from, to: body.toDate, side: body.side });
    const fmt = (n: number) => n.toFixed(2);
    const table = [
      `Statement of account${st.partyName ? ` for ${st.partyName}` : ''}, ${st.from} to ${st.to}`,
      '',
      `Opening balance: ${fmt(st.openingBalance)}`,
      ...st.lines.map(
        (l) =>
          `${l.date}  ${l.reference}  ${l.type}  debit ${fmt(l.debit)}  credit ${fmt(l.credit)}  balance ${fmt(l.balance)}`,
      ),
      `Closing balance: ${fmt(st.closingBalance)}`,
    ].join('\n');
    const message = [body.message?.trim(), table].filter(Boolean).join('\n\n');
    const subject = body.subject?.trim() || `Statement of account ${st.from} to ${st.to}`;
    for (const recipientEmail of recipients) {
      await this.reminders.create({
        targetType: st.side === 'Customer' ? 'receivable' : 'payable',
        targetId: partyId,
        channel: 'email',
        recipientEmail,
        subject,
        message,
      });
    }
    return { queued: recipients.length, statement: st };
  }
}
