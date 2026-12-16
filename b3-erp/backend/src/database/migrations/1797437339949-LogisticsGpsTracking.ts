import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GPS tracking (GAP-23): vehicle positions from the driver app or a device,
 * geofence arrival on trips and shipments, the exception workflow
 * (acknowledge / escalate / resolve) on tracking events, the project a
 * shipment delivers to, and where its proof of delivery was captured.
 */
export class LogisticsGpsTracking1797437339949 implements MigrationInterface {
  name = 'LogisticsGpsTracking1797437339949';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "logistics_vehicle_positions" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "vehicleId" character varying NOT NULL,
      "tripId" character varying,
      "shipmentId" character varying,
      "latitude" double precision NOT NULL,
      "longitude" double precision NOT NULL,
      "speed" double precision,
      "heading" double precision,
      "accuracy" double precision,
      "recordedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "source" character varying(20) NOT NULL DEFAULT 'driver-app',
      "recordedBy" character varying(100),
      "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_logistics_vehicle_positions" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_logistics_vehicle_positions_point" UNIQUE ("companyId", "vehicleId", "recordedAt"),
      CONSTRAINT "CHK_logistics_vehicle_positions_lat" CHECK ("latitude" BETWEEN -90 AND 90),
      CONSTRAINT "CHK_logistics_vehicle_positions_lng" CHECK ("longitude" BETWEEN -180 AND 180)
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_logistics_vehicle_positions_companyId" ON "logistics_vehicle_positions" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_logistics_vehicle_positions_trip" ON "logistics_vehicle_positions" ("tripId", "recordedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_logistics_vehicle_positions_shipment" ON "logistics_vehicle_positions" ("shipmentId", "recordedAt")`,
    );

    await queryRunner.query(`ALTER TABLE "logistics_tracking_events"
      ADD "exceptionStatus" character varying(20),
      ADD "acknowledgedAt" TIMESTAMP,
      ADD "acknowledgedBy" character varying(100),
      ADD "escalatedAt" TIMESTAMP,
      ADD "escalatedBy" character varying(100),
      ADD "escalatedTo" character varying(200),
      ADD "resolvedBy" character varying(100)`);
    await queryRunner.query(`UPDATE "logistics_tracking_events"
      SET "exceptionStatus" = CASE WHEN "isResolved" THEN 'Resolved' ELSE 'Open' END
      WHERE "isException" = true`);

    await queryRunner.query(`ALTER TABLE "logistics_trips" ADD "arrivedAt" TIMESTAMP`);

    await queryRunner.query(`ALTER TABLE "logistics_shipments"
      ADD "projectId" character varying,
      ADD "destinationLatitude" numeric(10,8),
      ADD "destinationLongitude" numeric(11,8),
      ADD "arrivedAt" TIMESTAMP,
      ADD "deliveryLatitude" numeric(10,8),
      ADD "deliveryLongitude" numeric(11,8)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_logistics_shipments_projectId" ON "logistics_shipments" ("projectId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_logistics_shipments_projectId"`);
    await queryRunner.query(`ALTER TABLE "logistics_shipments"
      DROP COLUMN "deliveryLongitude",
      DROP COLUMN "deliveryLatitude",
      DROP COLUMN "arrivedAt",
      DROP COLUMN "destinationLongitude",
      DROP COLUMN "destinationLatitude",
      DROP COLUMN "projectId"`);
    await queryRunner.query(`ALTER TABLE "logistics_trips" DROP COLUMN "arrivedAt"`);
    await queryRunner.query(`ALTER TABLE "logistics_tracking_events"
      DROP COLUMN "resolvedBy",
      DROP COLUMN "escalatedTo",
      DROP COLUMN "escalatedBy",
      DROP COLUMN "escalatedAt",
      DROP COLUMN "acknowledgedBy",
      DROP COLUMN "acknowledgedAt",
      DROP COLUMN "exceptionStatus"`);
    await queryRunner.query(`DROP TABLE "logistics_vehicle_positions"`);
  }
}
