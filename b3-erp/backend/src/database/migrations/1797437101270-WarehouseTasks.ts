import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 putaway: warehouse_tasks (putaway and pick tasks; a putaway is
 * created when a goods receipt lands in stock) and warehouse_bin_stock (how
 * much of an item sits in each storage location of a warehouse).
 */
export class WarehouseTasks1797437101270 implements MigrationInterface {
  name = 'WarehouseTasks1797437101270';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "warehouse_tasks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "taskNumber" character varying(30) NOT NULL, "taskType" character varying(20) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'OPEN', "priority" character varying(10) NOT NULL DEFAULT 'MEDIUM', "warehouseId" character varying(36) NOT NULL, "itemId" character varying(36) NOT NULL, "itemCode" character varying(100), "itemName" character varying(255), "uom" character varying(30), "quantity" numeric(15,4) NOT NULL, "fromLocationId" character varying(36), "fromLocationCode" character varying(100), "toLocationId" character varying(36), "toLocationCode" character varying(100), "suggestedLocationId" character varying(36), "suggestedLocationCode" character varying(100), "suggestionReason" character varying(255), "sourceType" character varying(50), "sourceId" character varying(36), "sourceLineId" character varying(36), "sourceReference" character varying(100), "stockEntryId" character varying(36), "assignedTo" character varying(100), "dueAt" TIMESTAMP WITH TIME ZONE, "startedAt" TIMESTAMP WITH TIME ZONE, "completedAt" TIMESTAMP WITH TIME ZONE, "completedBy" character varying(100), "remarks" text, "createdBy" character varying(100), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_warehouse_tasks_company_number" UNIQUE ("companyId", "taskNumber"), CONSTRAINT "UQ_warehouse_tasks_source_line" UNIQUE ("companyId", "sourceType", "sourceLineId"), CONSTRAINT "PK_warehouse_tasks" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warehouse_tasks_company" ON "warehouse_tasks" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warehouse_tasks_status" ON "warehouse_tasks" ("companyId", "status")`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "warehouse_bin_stock" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "warehouseId" character varying(36) NOT NULL, "locationId" character varying(36) NOT NULL, "itemId" character varying(36) NOT NULL, "itemCode" character varying(100), "itemName" character varying(255), "uom" character varying(30), "quantity" numeric(15,4) NOT NULL DEFAULT '0', "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_warehouse_bin_stock_location_item" UNIQUE ("companyId", "locationId", "itemId"), CONSTRAINT "PK_warehouse_bin_stock" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warehouse_bin_stock_company" ON "warehouse_bin_stock" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warehouse_bin_stock_warehouse" ON "warehouse_bin_stock" ("companyId", "warehouseId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "warehouse_bin_stock"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "warehouse_tasks"`);
  }
}
