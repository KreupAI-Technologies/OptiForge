import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * service_requests, service_request_history and sla_configurations were
 * created by the Prisma baseline and are now TypeORM entities. Align the
 * timestamp defaults with the entities (CURRENT_TIMESTAMP and now() are the
 * same function) and drop the equipment FK: equipment_registry has no
 * TypeORM entity, so the schema check cannot declare it (equipmentId stays an
 * optional reference, as it already was ON DELETE SET NULL).
 */
export class AlignAfterSalesDrift1797460300000 implements MigrationInterface {
  name = 'AlignAfterSalesDrift1797460300000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "service_requests" DROP CONSTRAINT IF EXISTS "service_requests_equipmentId_fkey"`,
    );
    for (const [table, cols] of [
      ['sla_configurations', ['createdAt', 'updatedAt']],
      ['service_requests', ['requestDate', 'createdAt', 'updatedAt']],
      ['service_request_history', ['performedAt', 'createdAt']],
    ] as const) {
      for (const col of cols) {
        await q.query(`ALTER TABLE "${table}" ALTER COLUMN "${col}" SET DEFAULT now()`);
      }
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const [table, cols] of [
      ['sla_configurations', ['createdAt', 'updatedAt']],
      ['service_requests', ['requestDate', 'createdAt', 'updatedAt']],
      ['service_request_history', ['performedAt', 'createdAt']],
    ] as const) {
      for (const col of cols) {
        await q.query(`ALTER TABLE "${table}" ALTER COLUMN "${col}" SET DEFAULT CURRENT_TIMESTAMP`);
      }
    }
    await q.query(
      `ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "equipment_registry"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
    );
  }
}
