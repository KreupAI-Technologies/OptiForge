import { BadRequestException, Injectable } from '@nestjs/common';
import { Between, DataSource, In, Not } from 'typeorm';
import { AccountType, ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { Budget, BudgetLine, BudgetStatus } from '../entities/budget.entity';
import { CostCenter } from '../entities/cost-accounting.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';
import { Invoice, InvoiceStatus, InvoiceType } from '../entities/invoice.entity';
import { PostingKey } from '../posting/posting-keys';
import {
  CostCenterActual,
  costCenterRows,
  monthKeys,
  monthlyMatrix,
  prorate,
  revenueByParty,
  round2,
} from './financial-analysis';
import {
  FinancialStatementsService,
  NO_COST_CENTER,
  RangeQuery,
} from './financial-statements.service';

const COUNTED = [EntryStatus.POSTED, EntryStatus.REVERSED];
const NOT_REVENUE = [InvoiceStatus.DRAFT, InvoiceStatus.CANCELLED, InvoiceStatus.VOID];
const BUDGETS_IN_FORCE = [
  BudgetStatus.APPROVED,
  BudgetStatus.ACTIVE,
  BudgetStatus.REVISED,
  BudgetStatus.CLOSED,
];
const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const days = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/**
 * Finance analysis reports for the signed-in company: revenue by customer
 * (posted sales invoices less credit notes), monthly account trends, cost
 * centres against budget, and tax accounts. Read from the ledger and invoices.
 */
@Injectable()
export class FinancialAnalysisService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly statements: FinancialStatementsService,
  ) {}

  async revenueByCustomer(q: RangeQuery) {
    const { from, to } = await this.statements.range(q);
    const prevTo = addDays(from, -1);
    const prevFrom = addDays(prevTo, -(days(from, to) - 1));
    const docs = await this.dataSource.getRepository(Invoice).find({
      where: {
        invoiceType: In([InvoiceType.SALES_INVOICE, InvoiceType.CREDIT_NOTE]),
        status: Not(In(NOT_REVENUE)),
        isPosted: true,
        invoiceDate: Between(prevFrom, to) as any,
      },
      select: ['partyId', 'partyName', 'invoiceType', 'invoiceDate', 'totalAmount', 'taxAmount'],
    });
    const customers = revenueByParty(
      docs.map((d) => ({
        partyId: d.partyId,
        partyName: d.partyName,
        isCreditNote: d.invoiceType === InvoiceType.CREDIT_NOTE,
        date: String(d.invoiceDate).slice(0, 10),
        subtotal: netOfTax(d),
        tax: Number(d.taxAmount ?? 0),
      })),
      from,
      to,
      prevFrom,
      prevTo,
    );
    const revenue = round2(customers.reduce((s, c) => s + c.revenue, 0));
    const previous = round2(customers.reduce((s, c) => s + c.previous, 0));
    return {
      periodStart: from,
      periodEnd: to,
      comparePeriod: { start: prevFrom, end: prevTo },
      customers,
      totals: {
        revenue,
        previous,
        growth: previous ? round2(((revenue - previous) / Math.abs(previous)) * 100) : null,
        tax: round2(customers.reduce((s, c) => s + c.tax, 0)),
        invoices: customers.reduce((s, c) => s + c.invoices, 0),
        creditNotes: customers.reduce((s, c) => s + c.creditNotes, 0),
        customers: customers.filter((c) => c.revenue || c.invoices).length,
      },
    };
  }

  /** One customer's posted sales invoices and credit notes in the period. */
  async customerDocuments(partyId: string, q: RangeQuery) {
    if (!partyId) throw new BadRequestException('partyId is required');
    const { from, to } = await this.statements.range(q);
    const docs = await this.dataSource.getRepository(Invoice).find({
      where: {
        partyId,
        invoiceType: In([InvoiceType.SALES_INVOICE, InvoiceType.CREDIT_NOTE]),
        status: Not(In(NOT_REVENUE)),
        isPosted: true,
        invoiceDate: Between(from, to) as any,
      },
      order: { invoiceDate: 'ASC' },
    });
    return {
      periodStart: from,
      periodEnd: to,
      partyId,
      partyName: docs[0]?.partyName ?? null,
      documents: docs.map((d) => ({
        id: d.id,
        invoiceNumber: d.invoiceNumber,
        invoiceType: d.invoiceType,
        invoiceDate: String(d.invoiceDate).slice(0, 10),
        dueDate: d.dueDate ? String(d.dueDate).slice(0, 10) : null,
        status: d.status,
        subtotal: round2(netOfTax(d)),
        tax: round2(Number(d.taxAmount ?? 0)),
        total: round2(Number(d.totalAmount ?? 0)),
        balance: round2(Number(d.balanceAmount ?? 0)),
      })),
    };
  }

  /** Income or expense per account per month, for the last `months` months to `endDate`. */
  async monthlyTrend(q: { type?: string; months?: string; endDate?: string }) {
    const type =
      q.type === 'Income'
        ? AccountType.INCOME
        : q.type === undefined || q.type === 'Expense'
          ? AccountType.EXPENSE
          : null;
    if (!type) throw new BadRequestException('type must be Income or Expense');
    const count = q.months === undefined ? 12 : Number(q.months);
    if (!Number.isInteger(count) || count < 1 || count > 36)
      throw new BadRequestException('months must be 1 to 36');
    const to = this.statements.day(q.endDate, 'endDate') ?? new Date().toISOString().slice(0, 10);
    const months = monthKeys(to, count);
    const from = `${months[0]}-01`;
    const raw = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .innerJoin(ChartOfAccounts, 'a', 'a.id = g.accountId')
      .select(`to_char(g.postingDate, 'YYYY-MM')`, 'month')
      .addSelect('g.accountId', 'accountId')
      .addSelect('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('a.accountType = :type', { type })
      .andWhere('g.postingDate >= :from AND g.postingDate <= :to', { from, to })
      .groupBy('month')
      .addGroupBy('g.accountId')
      .getRawMany<{ month: string; accountId: string; net: string }>();
    const sign = type === AccountType.INCOME ? -1 : 1;
    const accounts = (await this.statements.accounts()).filter((a) => a.type === type);
    return {
      type,
      periodStart: from,
      periodEnd: to,
      ...monthlyMatrix(
        raw.map((r) => ({ month: r.month, accountId: r.accountId, amount: sign * Number(r.net) })),
        accounts,
        months,
      ),
    };
  }

  /** Income and expense posted per cost centre in the period, against the budget for those dates (pro rata). */
  async costCenters(q: RangeQuery) {
    const { from, to } = await this.statements.range(q);
    const raw = await this.dataSource
      .getRepository(GeneralLedger)
      .createQueryBuilder('g')
      .innerJoin(ChartOfAccounts, 'a', 'a.id = g.accountId')
      .select('g.costCenter', 'costCenter')
      .addSelect('a.accountType', 'type')
      .addSelect('COALESCE(SUM(g.debitAmount - g.creditAmount), 0)', 'net')
      .where('g.status IN (:...statuses)', { statuses: COUNTED })
      .andWhere('a.accountType IN (:...types)', {
        types: [AccountType.INCOME, AccountType.EXPENSE],
      })
      .andWhere('g.postingDate >= :from AND g.postingDate <= :to', { from, to })
      .groupBy('g.costCenter')
      .addGroupBy('a.accountType')
      .getRawMany<{ costCenter: string | null; type: AccountType; net: string }>();
    const actuals: CostCenterActual[] = raw.map((r) => ({
      costCenter: r.costCenter || null,
      income: r.type === AccountType.INCOME ? -Number(r.net) : 0,
      expense: r.type === AccountType.EXPENSE ? Number(r.net) : 0,
    }));
    const masters = await this.dataSource
      .getRepository(CostCenter)
      .find({ where: { isActive: true } });

    // Budget lines on expense accounts, by the line's cost centre or else the budget's.
    const budgets = await this.dataSource
      .getRepository(Budget)
      .find({ where: { status: In(BUDGETS_IN_FORCE) } });
    const expenseIds = new Set(
      (await this.statements.accounts())
        .filter((a) => a.type === AccountType.EXPENSE)
        .map((a) => a.id),
    );
    const planned = new Map<string, number>();
    if (budgets.length) {
      const lines = await this.dataSource
        .getRepository(BudgetLine)
        .find({ where: { budgetId: In(budgets.map((b) => b.id)) } });
      const byId = new Map(budgets.map((b) => [b.id, b]));
      for (const l of lines) {
        const b = byId.get(l.budgetId)!;
        const code = l.costCenter || b.costCenter;
        if (!code || !expenseIds.has(l.accountId)) continue;
        const part = prorate(
          Number(l.annualBudgetedAmount ?? 0),
          String(b.startDate).slice(0, 10),
          String(b.endDate).slice(0, 10),
          from,
          to,
        );
        planned.set(code, round2((planned.get(code) ?? 0) + part));
      }
    }
    const rows = costCenterRows(
      actuals,
      masters.map((m) => ({
        code: m.costCenterCode,
        name: m.costCenterName,
        manager: m.managerName ?? null,
      })),
      planned,
      NO_COST_CENTER,
    );
    return {
      periodStart: from,
      periodEnd: to,
      noCostCenter: NO_COST_CENTER,
      costCenters: rows,
      totals: {
        income: round2(rows.reduce((s, r) => s + r.income, 0)),
        expense: round2(rows.reduce((s, r) => s + r.expense, 0)),
        budget: round2(rows.reduce((s, r) => s + r.budget, 0)),
        unassignedExpense: rows.find((r) => r.code === NO_COST_CENTER)?.expense ?? 0,
      },
    };
  }

  /** GST and TDS ledger accounts: opening, posted in the period, closing, and the net GST payable. */
  async taxSummary(q: RangeQuery) {
    const { from, to } = await this.statements.range(q);
    const coa = await this.dataSource.getRepository(ChartOfAccounts).find({
      select: [
        'id',
        'accountCode',
        'accountName',
        'accountType',
        'isTaxAccount',
        'taxType',
        'allowPosting',
      ],
    });
    const keyed = {
      output: await this.statements.postingAccountIds([
        PostingKey.GST_OUTPUT_CGST,
        PostingKey.GST_OUTPUT_SGST,
        PostingKey.GST_OUTPUT_IGST,
      ]),
      input: await this.statements.postingAccountIds([PostingKey.GST_INPUT]),
      tdsPayable: await this.statements.postingAccountIds([PostingKey.TDS_PAYABLE]),
      tdsReceivable: await this.statements.postingAccountIds([PostingKey.TDS_RECEIVABLE]),
    };
    const taxIds = new Set<string>([
      ...keyed.output,
      ...keyed.input,
      ...keyed.tdsPayable,
      ...keyed.tdsReceivable,
    ]);
    for (const a of coa) if (a.isTaxAccount && a.allowPosting !== false) taxIds.add(a.id);
    const ids = [...taxIds];
    const repo = this.dataSource.getRepository(GeneralLedger);
    const sums = async (range: { from?: string; to: string }) => {
      if (!ids.length) return new Map<string, { debit: number; credit: number }>();
      const qb = repo
        .createQueryBuilder('g')
        .select('g.accountId', 'accountId')
        .addSelect('COALESCE(SUM(g.debitAmount), 0)', 'debit')
        .addSelect('COALESCE(SUM(g.creditAmount), 0)', 'credit')
        .where('g.status IN (:...statuses)', { statuses: COUNTED })
        .andWhere('g.accountId IN (:...ids)', { ids })
        .andWhere('g.postingDate <= :to', { to: range.to });
      if (range.from) qb.andWhere('g.postingDate >= :from', { from: range.from });
      const rows = await qb
        .groupBy('g.accountId')
        .getRawMany<{ accountId: string; debit: string; credit: string }>();
      return new Map(
        rows.map((r) => [r.accountId, { debit: Number(r.debit), credit: Number(r.credit) }]),
      );
    };
    const [before, during] = await Promise.all([
      sums({ to: addDays(from, -1) }),
      sums({ from, to }),
    ]);
    const groupOf = (id: string, a: ChartOfAccounts) =>
      keyed.output.has(id)
        ? 'GST output'
        : keyed.input.has(id)
          ? 'GST input'
          : keyed.tdsPayable.has(id)
            ? 'TDS payable'
            : keyed.tdsReceivable.has(id)
              ? 'TDS receivable'
              : a.taxType || 'Other tax';
    const accounts = coa
      .filter((a) => taxIds.has(a.id))
      .map((a) => {
        const o = before.get(a.id) ?? { debit: 0, credit: 0 };
        const p = during.get(a.id) ?? { debit: 0, credit: 0 };
        // Liabilities read as credit balances, assets as debit balances.
        const sign = a.accountType === AccountType.LIABILITY ? -1 : 1;
        const opening = round2(sign * (o.debit - o.credit));
        return {
          accountId: a.id,
          accountCode: a.accountCode,
          accountName: a.accountName,
          group: groupOf(a.id, a),
          side: a.accountType === AccountType.LIABILITY ? 'payable' : 'recoverable',
          opening,
          debit: round2(p.debit),
          credit: round2(p.credit),
          closing: round2(opening + sign * (p.debit - p.credit)),
        };
      })
      .filter(
        (r) =>
          r.opening ||
          r.debit ||
          r.credit ||
          keyed.output.has(r.accountId) ||
          keyed.input.has(r.accountId),
      )
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode));
    const net = (set: Set<string>, creditSide: boolean) =>
      round2(
        accounts
          .filter((r) => set.has(r.accountId))
          .reduce((s, r) => s + (creditSide ? r.credit - r.debit : r.debit - r.credit), 0),
      );
    const gstOutput = net(keyed.output, true);
    const gstInput = net(keyed.input, false);
    return {
      periodStart: from,
      periodEnd: to,
      accounts,
      summary: {
        gstOutput,
        gstInput,
        netGstPayable: round2(gstOutput - gstInput),
        tdsDeducted: net(keyed.tdsPayable, true),
        tdsSuffered: net(keyed.tdsReceivable, false),
      },
    };
  }
}

/**
 * Revenue of a document as the ledger books it: the invoice total less its
 * tax (header discount and charges included). The stored `subtotal` column
 * is not maintained by every writer, so it is not used.
 */
function netOfTax(d: Pick<Invoice, 'totalAmount' | 'taxAmount'>): number {
  return Number(d.totalAmount ?? 0) - Number(d.taxAmount ?? 0);
}
