import { BadRequestException, Injectable } from '@nestjs/common';
import { InvoiceType } from '../entities/invoice.entity';
import { buildCashForecast, ForecastAssumptions, OpenItem } from './cash-forecast';
import { FinancialStatementsService } from './financial-statements.service';
import { InvoiceService } from './invoice.service';

export interface CashForecastQuery {
  horizonDays?: string;
  bucket?: string;
  collectionEfficiency?: string;
  collectionDelayDays?: string;
  paymentDelayDays?: string;
  includeRunRate?: string;
}

const RUN_RATE_DAYS = 90;

function num(v: string | undefined, name: string, def: number, min: number, max: number): number {
  if (v === undefined || v === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new BadRequestException(`${name} must be a number from ${min} to ${max}`);
  }
  return n;
}

/** Cash forecast for the signed-in company from its open invoices and cash balance. */
@Injectable()
export class CashForecastService {
  constructor(
    private readonly statements: FinancialStatementsService,
    private readonly invoices: InvoiceService,
  ) {}

  async forecast(q: CashForecastQuery) {
    if (q.bucket && q.bucket !== 'week' && q.bucket !== 'month') {
      throw new BadRequestException('bucket must be week or month');
    }
    const assumptions: ForecastAssumptions = {
      horizonDays: Math.round(num(q.horizonDays, 'horizonDays', 90, 7, 366)),
      bucket: (q.bucket as 'week' | 'month') || 'week',
      collectionEfficiency: num(q.collectionEfficiency, 'collectionEfficiency', 100, 0, 100),
      collectionDelayDays: Math.round(
        num(q.collectionDelayDays, 'collectionDelayDays', 0, -60, 180),
      ),
      paymentDelayDays: Math.round(num(q.paymentDelayDays, 'paymentDelayDays', 0, -60, 180)),
    };
    const includeRunRate = q.includeRunRate !== 'false';
    const today = new Date().toISOString().slice(0, 10);
    const [opening, ar, ap, runRate] = await Promise.all([
      this.statements.cashBalance(today),
      this.invoices.openItems(InvoiceType.SALES_INVOICE),
      this.invoices.openItems(InvoiceType.PURCHASE_INVOICE),
      includeRunRate ? this.statements.otherPaymentsPerDay(RUN_RATE_DAYS) : Promise.resolve(null),
    ]);
    const items = (rows: Awaited<ReturnType<InvoiceService['openItems']>>): OpenItem[] =>
      rows.map((r) => ({
        documentNumber: r.documentNumber,
        partyName: r.partyName,
        dueDate: String(r.dueDate ?? r.invoiceDate).slice(0, 10),
        amount: Number(r.balanceAmount),
      }));
    return {
      today,
      assumptions: { ...assumptions, includeRunRate },
      runRate: runRate ? { ...runRate, days: RUN_RATE_DAYS } : null,
      openReceivables: ar.length,
      openPayables: ap.length,
      ...buildCashForecast({
        today,
        openingBalance: opening,
        receivables: items(ar),
        payables: items(ap),
        otherPaymentsPerDay: runRate?.perDay ?? 0,
        assumptions,
      }),
      generatedAt: new Date(),
    };
  }
}
