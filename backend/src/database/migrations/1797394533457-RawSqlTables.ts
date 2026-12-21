import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-19: tables behind the packaging, dock door, yard and cross-dock screens.
 * They existed only in the frozen prisma/manual SQL (so a database built from
 * migrations lacked them) and had no company column, so every company saw
 * every row through raw SQL. Now they are TypeORM entities with companyId.
 *
 * Written to run on both kinds of database: on a fresh one it creates the
 * tables; on one built with prisma/manual (the Render demo) the tables already
 * exist, so only companyId and its index are added. Existing rows keep a null
 * companyId, which the tenant filter treats as shared: assign them to a
 * company (UPDATE ... SET "companyId" = ...) after upgrading.
 *
 * Also adds the status/flag columns the port and packaging-type screens use to
 * the Prisma Port and PackagingType tables.
 */
const UP: string[] = [
  `CREATE TABLE IF NOT EXISTS "logistics_dock_doors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "notes" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "doorNo" character varying(50) NOT NULL, "doorName" character varying(150), "type" character varying(30) NOT NULL DEFAULT 'inbound', "status" character varying(30) NOT NULL DEFAULT 'available', "currentVehicle" character varying(100), "carrier" character varying(200), "waitTime" integer NOT NULL DEFAULT '0', "assignedTo" character varying(150), "location" character varying(150), CONSTRAINT "PK_1c09b001c3c95cbf345a0e88b77" PRIMARY KEY ("id"))`,
  `ALTER TABLE "logistics_dock_doors" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_543f08fdc32375fd24b35a29eb" ON "logistics_dock_doors" ("companyId")`,
  `CREATE TABLE IF NOT EXISTS "logistics_yard_vehicles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "notes" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "vehicleNo" character varying(50) NOT NULL, "carrierName" character varying(200), "driverName" character varying(150), "driverPhone" character varying(50), "checkInTime" character varying(50), "parkingSpot" character varying(50), "vehicleType" character varying(30) NOT NULL DEFAULT 'truck', "status" character varying(30) NOT NULL DEFAULT 'checked-in', "appointmentNo" character varying(100), "dockAssigned" character varying(50), "estimatedDeparture" character varying(50), "waitTime" integer NOT NULL DEFAULT '0', "trailerNo" character varying(50), "sealNo" character varying(50), CONSTRAINT "PK_4cb03fe4d0ad2a94064a90bf904" PRIMARY KEY ("id"))`,
  `ALTER TABLE "logistics_yard_vehicles" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_d5ec07ddeb130a9d6a935c315c" ON "logistics_yard_vehicles" ("companyId")`,
  `CREATE TABLE IF NOT EXISTS "logistics_cross_dock_operations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "notes" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "operationNo" character varying(50), "inboundShipment" character varying(100), "outboundShipment" character varying(100), "carrier" character varying(200), "dockDoor" character varying(50), "status" character varying(30) NOT NULL DEFAULT 'receiving', "priority" character varying(20) NOT NULL DEFAULT 'medium', "itemCount" integer NOT NULL DEFAULT '0', "dwellTime" integer NOT NULL DEFAULT '0', "scheduledTime" character varying(50), "assignedTo" character varying(150), CONSTRAINT "PK_20492628da6b3428c4a54f07553" PRIMARY KEY ("id"))`,
  `ALTER TABLE "logistics_cross_dock_operations" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_f437de98290b44d8b475e9e629" ON "logistics_cross_dock_operations" ("companyId")`,
  `CREATE TABLE IF NOT EXISTS "packaging_materials" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "projectId" character varying(100), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "name" character varying(200) NOT NULL, "category" character varying(50) NOT NULL DEFAULT 'Protection', "currentStock" numeric(12,2) NOT NULL DEFAULT '0', "required" numeric(12,2) NOT NULL DEFAULT '0', "unit" character varying(30) NOT NULL DEFAULT 'pcs', "status" character varying(30) NOT NULL DEFAULT 'Available', CONSTRAINT "PK_ba323225bca0fcead448a447f7f" PRIMARY KEY ("id"))`,
  `ALTER TABLE "packaging_materials" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_ef30231a4bd81a35a5641198d5" ON "packaging_materials" ("companyId")`,
  `CREATE INDEX IF NOT EXISTS "IDX_e74cc87c72716fd0319efd0e41" ON "packaging_materials" ("projectId")`,
  `CREATE TABLE IF NOT EXISTS "packaging_jobs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "projectId" character varying(100), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "woNumber" character varying(100), "productName" character varying(200), "quantity" integer NOT NULL DEFAULT '0', "status" character varying(30) NOT NULL DEFAULT 'In Queue', "packingTeam" character varying(150), "startDate" date, "completionDate" date, "materialsUsed" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_3fe2ec600d734315ec5819537f0" PRIMARY KEY ("id"))`,
  `ALTER TABLE "packaging_jobs" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_8415f6b698841a11ae504f86c3" ON "packaging_jobs" ("companyId")`,
  `CREATE INDEX IF NOT EXISTS "IDX_640f7f20d44d2948eee51bf0f4" ON "packaging_jobs" ("projectId")`,
  `CREATE TABLE IF NOT EXISTS "packaging_staging" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "projectId" character varying(100), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "woNumber" character varying(100), "productName" character varying(200), "quantity" integer NOT NULL DEFAULT '0', "packingComplete" boolean NOT NULL DEFAULT false, "shippingBillNumber" character varying(100), "status" character varying(30) NOT NULL DEFAULT 'Staging', "stagedDate" date, "customerName" character varying(200), "deliveryAddress" text, "transportMethod" character varying(50) NOT NULL DEFAULT 'Own Vehicle', CONSTRAINT "PK_ad23a99b863669e3fe5785a24a8" PRIMARY KEY ("id"))`,
  `ALTER TABLE "packaging_staging" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_039a8ecb92f8a5114e3b3f37b5" ON "packaging_staging" ("companyId")`,
  `CREATE INDEX IF NOT EXISTS "IDX_abd089f855426311eea017faff" ON "packaging_staging" ("projectId")`,
  `CREATE TABLE IF NOT EXISTS "packaging_shipping_bills" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "projectId" character varying(100), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "billNumber" character varying(100) NOT NULL, "orderNumber" character varying(100), "customerName" character varying(200), "destination" character varying(250), "items" jsonb NOT NULL DEFAULT '[]', "totalPackages" integer NOT NULL DEFAULT '0', "totalWeight" character varying(50), "status" character varying(30) NOT NULL DEFAULT 'Draft', CONSTRAINT "PK_6ea017731155dc3276a29667b33" PRIMARY KEY ("id"))`,
  `ALTER TABLE "packaging_shipping_bills" ADD COLUMN IF NOT EXISTS "companyId" character varying(36)`,
  `CREATE INDEX IF NOT EXISTS "IDX_21c27a25fe0d73c0588f458d6f" ON "packaging_shipping_bills" ("companyId")`,
  `CREATE INDEX IF NOT EXISTS "IDX_0b51fbbd5d1e4222dd609ea11d" ON "packaging_shipping_bills" ("projectId")`,
  `ALTER TABLE "logistics_ports" ADD COLUMN IF NOT EXISTS "customsAvailable" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "logistics_ports" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'Active'`,
  `ALTER TABLE "logistics_packaging_types" ADD COLUMN IF NOT EXISTS "recyclable" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "logistics_packaging_types" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'Active'`,
];

const DOWN: string[] = [
  `ALTER TABLE "logistics_packaging_types" DROP COLUMN IF EXISTS "status"`,
  `ALTER TABLE "logistics_packaging_types" DROP COLUMN IF EXISTS "recyclable"`,
  `ALTER TABLE "logistics_ports" DROP COLUMN IF EXISTS "status"`,
  `ALTER TABLE "logistics_ports" DROP COLUMN IF EXISTS "customsAvailable"`,
  `DROP TABLE IF EXISTS "packaging_shipping_bills"`,
  `DROP TABLE IF EXISTS "packaging_staging"`,
  `DROP TABLE IF EXISTS "packaging_jobs"`,
  `DROP TABLE IF EXISTS "packaging_materials"`,
  `DROP TABLE IF EXISTS "logistics_cross_dock_operations"`,
  `DROP TABLE IF EXISTS "logistics_yard_vehicles"`,
  `DROP TABLE IF EXISTS "logistics_dock_doors"`,
];

export class RawSqlTables1797394533457 implements MigrationInterface {
  name = 'RawSqlTables1797394533457';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const sql of UP) {
      await queryRunner.query(sql);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const sql of DOWN) {
      await queryRunner.query(sql);
    }
  }
}
