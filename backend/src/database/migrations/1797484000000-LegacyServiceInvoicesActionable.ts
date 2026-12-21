import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Service invoices carried over from the old document store
 * (1797470200000) as sent / overdue were given the posted state with no
 * Finance invoice behind them: post() takes drafts only, sync() skips them
 * and cancel() refused them, so they could not be billed or settled.
 *
 * Those with nothing collected go back to draft, to be posted to Finance (or
 * cancelled) like any other; part-paid ones become partially_paid and are
 * settled through POST after-sales/billing/invoices/:id/legacy-payment.
 * Invoices posted through Finance always carry financeInvoiceId and are not
 * touched. Idempotent.
 */
export class LegacyServiceInvoicesActionable1797484000000 implements MigrationInterface {
  name = 'LegacyServiceInvoicesActionable1797484000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE "service_invoices"
      SET "status" = 'draft', "paymentStatus" = 'pending', "balanceDue" = "grandTotal",
        "timeline" = COALESCE("timeline", '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'by', 'system',
          'action', 'reopened', 'note', 'Sent before Finance existed; post it to Finance to bill it'))
      WHERE "status" = 'posted' AND "financeInvoiceId" IS NULL AND COALESCE("amountPaid", 0) = 0`);
    await q.query(`UPDATE "service_invoices" SET "status" = 'partially_paid'
      WHERE "status" = 'posted' AND "financeInvoiceId" IS NULL AND COALESCE("amountPaid", 0) > 0
        AND COALESCE("amountPaid", 0) < "grandTotal"`);
    await q.query(`UPDATE "service_invoices" SET "status" = 'paid', "paymentStatus" = 'paid', "balanceDue" = 0
      WHERE "status" IN ('posted', 'partially_paid') AND "financeInvoiceId" IS NULL
        AND "grandTotal" > 0 AND COALESCE("amountPaid", 0) >= "grandTotal"`);
  }

  public async down(): Promise<void> {
    // Data repair only; the earlier states were not actionable.
  }
}
