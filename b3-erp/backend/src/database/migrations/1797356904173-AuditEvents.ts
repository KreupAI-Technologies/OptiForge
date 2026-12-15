import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Audit trail (GAP-11). audit_events is append-only: a trigger refuses
 * UPDATE, DELETE and TRUNCATE, so the application (or anyone with its
 * database login) cannot rewrite history. Retention is a database-owner task
 * (disable the trigger in a maintenance window, archive, re-enable).
 */
export class AuditEvents1797356904173 implements MigrationInterface {
  name = 'AuditEvents1797356904173';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "audit_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "companyId" character varying(64), "userId" character varying(64), "correlationId" character varying(64), "action" character varying(16) NOT NULL, "entityName" character varying(120) NOT NULL, "tableName" character varying(120) NOT NULL, "entityId" character varying(200), "changes" jsonb, CONSTRAINT "PK_910f64d901a5c3e9878f0d4a407" PRIMARY KEY ("id"))`,
    );
    await q.query(
      `CREATE INDEX "IDX_024d33fe2fa7149b01d099a1ff" ON "audit_events" ("userId", "occurredAt")`,
    );
    await q.query(
      `CREATE INDEX "IDX_526db8c06af0f33890f0924c8c" ON "audit_events" ("tableName", "entityId")`,
    );
    await q.query(
      `CREATE INDEX "IDX_b400f19d405cfd0fe3122a225d" ON "audit_events" ("companyId", "occurredAt")`,
    );
    await q.query(`
      CREATE OR REPLACE FUNCTION audit_events_append_only() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'audit_events is append-only (% refused)', TG_OP;
      END;
      $$ LANGUAGE plpgsql`);
    await q.query(`
      CREATE TRIGGER audit_events_no_change
        BEFORE UPDATE OR DELETE ON "audit_events"
        FOR EACH ROW EXECUTE FUNCTION audit_events_append_only()`);
    await q.query(`
      CREATE TRIGGER audit_events_no_truncate
        BEFORE TRUNCATE ON "audit_events"
        FOR EACH STATEMENT EXECUTE FUNCTION audit_events_append_only()`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "audit_events"`);
    await q.query(`DROP FUNCTION IF EXISTS audit_events_append_only()`);
  }
}
