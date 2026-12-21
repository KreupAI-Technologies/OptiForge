import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sales order fields kept in the attachments jsonb envelope that nothing
 * wrote through the app and nothing read (advance/credit figures, cost and
 * margin estimates, linked-record id lists, tags, PO date/value, packaging
 * requirements, customer code, a documents map). Linked invoices, shipments
 * and returns are found by their own orderId columns. The stale keys go.
 */
export class SalesOrderDropUnreadExtras1798100000000 implements MigrationInterface {
  name = 'SalesOrderDropUnreadExtras1798100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const keys = [
      'customerCode',
      'poDate',
      'poValue',
      'advanceAmount',
      'advanceReceived',
      'creditLimit',
      'creditUtilized',
      'packagingRequirements',
      'productionOrderId',
      'workOrderIds',
      'assignedTeam',
      'estimatedCost',
      'estimatedMargin',
      'marginPercentage',
      'invoiceIds',
      'shipmentIds',
      'returnIds',
      'tags',
      'documents',
    ];
    await queryRunner.query(
      `UPDATE "sales_orders" SET "attachments" = "attachments" - $1::text[]
        WHERE jsonb_typeof("attachments") = 'object' AND "attachments" ?| $1::text[]`,
      [keys],
    );
  }

  public async down(): Promise<void> {
    // The removed keys were never read; nothing to restore.
  }
}
