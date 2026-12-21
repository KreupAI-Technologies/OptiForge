import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlignSharedTablesWithPrisma1797366726687 implements MigrationInterface {
  name = 'AlignSharedTablesWithPrisma1797366726687';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "support_agents" ALTER COLUMN "avgResolutionTime" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_agents" ALTER COLUMN "avgResolutionTime" TYPE integer USING CASE WHEN "avgResolutionTime"::text ~ '^\\s*-?\\d+\\s*$' THEN trim("avgResolutionTime"::text)::integer END`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_agents" ALTER COLUMN "avgResolutionTime" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_agent_skills" ALTER COLUMN "agentName" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "sales_targets" ALTER COLUMN "name" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sales_quotations" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "status" SET DEFAULT 'draft'`,
    );
    await queryRunner.query(`ALTER TABLE "sales_quotations" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" TYPE character varying(50) USING "marginStatus"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" SET DEFAULT 'healthy'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" TYPE character varying(50) USING "priority"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" SET DEFAULT 'Medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" SET DEFAULT 'Pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "firstName" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "lastName" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_drivers" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_drivers" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "currentAddress" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseType" TYPE character varying(50) USING "licenseType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseIssueDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "experienceYears" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" TYPE character varying(50) USING "routeType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" SET DEFAULT 'Direct'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "originName" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "originAddress" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "destinationName" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "destinationAddress" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "estimatedDurationMinutes" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" TYPE character varying(50) USING "shipmentType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" SET DEFAULT 'Outbound'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_shipments" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "status" SET DEFAULT 'Draft'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_shipments" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" TYPE character varying(50) USING "priority"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" SET DEFAULT 'Normal'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" TYPE character varying(50) USING "shipmentMode"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" SET DEFAULT 'Road'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleName" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" TYPE character varying(50) USING "vehicleType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" SET DEFAULT 'Truck'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" TYPE character varying(50) USING "ownershipType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" SET DEFAULT 'Own'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_vehicles" ALTER COLUMN "year" DROP NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" TYPE character varying(50) USING "fuelType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" SET DEFAULT 'Diesel'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "registrationDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "registrationExpiryDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_fuel_records" ALTER COLUMN "fuelId" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" TYPE character varying(50) USING "transportMethod"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" SET DEFAULT 'Own Vehicle'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" SET DEFAULT 'Pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_41b518d43965f3ec6921259f94"`);
    await queryRunner.query(`ALTER TABLE "it_user_sessions" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "it_user_sessions" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "it_user_sessions" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "it_user_sessions" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" TYPE character varying(50) USING "warehouseType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" SET DEFAULT 'Main Warehouse'`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "core_warehouses" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "core_warehouses" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" SET DEFAULT 'Scheduled'`,
    );
    await queryRunner.query(`ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" TYPE character varying(50) USING "reasonType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" SET DEFAULT 'Both'`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "hr_employees" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_employees" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_employees" ALTER COLUMN "status" SET DEFAULT 'On Probation'`,
    );
    await queryRunner.query(`ALTER TABLE "hr_employees" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "startDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "startDate" TYPE date USING CASE WHEN "startDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("startDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "startDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "endDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "endDate" TYPE date USING CASE WHEN "endDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("endDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "endDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_skill_assessments" ALTER COLUMN "assessmentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_skill_assessments" ALTER COLUMN "assessmentDate" TYPE date USING CASE WHEN "assessmentDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("assessmentDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_skill_assessments" ALTER COLUMN "assessmentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "scheduledDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "scheduledDate" TYPE date USING CASE WHEN "scheduledDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("scheduledDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "scheduledDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "duration" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "duration" TYPE integer USING CASE WHEN "duration"::text ~ '^\\s*-?\\d+\\s*$' THEN trim("duration"::text)::integer END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "duration" DROP NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_hr_probation_reviews_company_type"`);
    await queryRunner.query(
      `ALTER TABLE "hr_probation_reviews" ALTER COLUMN "recordType" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "lastMaintenanceDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "lastMaintenanceDate" TYPE date USING CASE WHEN "lastMaintenanceDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("lastMaintenanceDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "lastMaintenanceDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "nextMaintenanceDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "nextMaintenanceDate" TYPE date USING CASE WHEN "nextMaintenanceDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("nextMaintenanceDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "nextMaintenanceDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "incidentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "incidentDate" TYPE date USING CASE WHEN "incidentDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("incidentDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "incidentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "filingDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "filingDate" TYPE date USING CASE WHEN "filingDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("filingDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "filingDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "inquiryStartDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "inquiryStartDate" TYPE date USING CASE WHEN "inquiryStartDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("inquiryStartDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "inquiryStartDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "violationDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "violationDate" TYPE date USING CASE WHEN "violationDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("violationDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "violationDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "reportedDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "reportedDate" TYPE date USING CASE WHEN "reportedDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("reportedDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "reportedDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewNumber" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" TYPE character varying(50) USING "reviewType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" SET DEFAULT 'Performance Review'`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewPeriodFrom" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewPeriodTo" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" SET DEFAULT 'Scheduled'`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "hr_grievances" ALTER COLUMN "incidentDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_grievances" ALTER COLUMN "incidentDate" TYPE date USING CASE WHEN "incidentDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("incidentDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_grievances" ALTER COLUMN "incidentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_disciplinary_actions" ALTER COLUMN "incidentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_disciplinary_actions" ALTER COLUMN "incidentDate" TYPE date USING CASE WHEN "incidentDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("incidentDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_disciplinary_actions" ALTER COLUMN "incidentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "issueDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "issueDate" TYPE date USING CASE WHEN "issueDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("issueDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "issueDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validFrom" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validFrom" TYPE date USING CASE WHEN "validFrom"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("validFrom"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validFrom" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validTo" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validTo" TYPE date USING CASE WHEN "validTo"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("validTo"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validTo" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certification_tracking" ALTER COLUMN "expiryDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certification_tracking" ALTER COLUMN "expiryDate" TYPE date USING CASE WHEN "expiryDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("expiryDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certification_tracking" ALTER COLUMN "expiryDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certificate_requests" ALTER COLUMN "requestDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certificate_requests" ALTER COLUMN "requestDate" TYPE date USING CASE WHEN "requestDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("requestDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certificate_requests" ALTER COLUMN "requestDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_returns" ALTER COLUMN "assignedDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_returns" ALTER COLUMN "assignedDate" TYPE date USING CASE WHEN "assignedDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("assignedDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_returns" ALTER COLUMN "assignedDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "requestDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "requestDate" TYPE date USING CASE WHEN "requestDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("requestDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "requestDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "fulfillmentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "fulfillmentDate" TYPE date USING CASE WHEN "fulfillmentDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("fulfillmentDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "fulfillmentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "expectedReturnDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "expectedReturnDate" TYPE date USING CASE WHEN "expectedReturnDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("expectedReturnDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "expectedReturnDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "actualReturnDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "actualReturnDate" TYPE date USING CASE WHEN "actualReturnDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("actualReturnDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "actualReturnDate" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "hr_amc_contracts" ALTER COLUMN "startDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_amc_contracts" ALTER COLUMN "startDate" TYPE date USING CASE WHEN "startDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("startDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_amc_contracts" ALTER COLUMN "startDate" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "hr_amc_contracts" ALTER COLUMN "endDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_amc_contracts" ALTER COLUMN "endDate" TYPE date USING CASE WHEN "endDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("endDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(`ALTER TABLE "hr_amc_contracts" ALTER COLUMN "endDate" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "tax_masters" ALTER COLUMN "taxType" TYPE character varying(50) USING "taxType"::text`,
    );
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxType" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxCategory" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "tax_masters" ALTER COLUMN "taxCategory" TYPE character varying(50) USING "taxCategory"::text`,
    );
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxCategory" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" SET DEFAULT 'Draft'`,
    );
    await queryRunner.query(`ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" TYPE character varying(50) USING "depreciationMethod"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" SET DEFAULT 'Straight Line'`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "fixed_assets" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "fixed_assets" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "category" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "category" TYPE character varying(50) USING "category"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "category" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "flowType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "flowType" TYPE character varying(50) USING "flowType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "flowType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" TYPE character varying(50) USING "source"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" SET DEFAULT 'Actual'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "budgetType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "budgets" ALTER COLUMN "budgetType" TYPE character varying(50) USING "budgetType"::text`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "budgetType" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "budgets" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "status" SET DEFAULT 'Draft'`);
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "startDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "crm_campaigns" ALTER COLUMN "startDate" TYPE date USING CASE WHEN "startDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("startDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "startDate" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "endDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "crm_campaigns" ALTER COLUMN "endDate" TYPE date USING CASE WHEN "endDate"::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substring("endDate"::text, 1, 10)::date END`,
    );
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "endDate" DROP NOT NULL`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5c3040c9014ee7435cdbfddf6a"`);
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" TYPE character varying(50) USING "type"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" SET DEFAULT 'compatibility'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" SET DEFAULT 'active'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "cpq_compatibility_entries" ALTER COLUMN "severity" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_compatibility_entries" ALTER COLUMN "severity" TYPE character varying(50) USING "severity"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_compatibility_entries" ALTER COLUMN "severity" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" TYPE character varying(50) USING "relationship"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" SET DEFAULT 'complement'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" TYPE character varying(50) USING "recommendationStrength"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" SET DEFAULT 'medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" TYPE character varying(50) USING "recommendationType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" SET DEFAULT 'best-match'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" TYPE character varying(50) USING "priority"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" SET DEFAULT 'medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_a4e5c9553604f5d3716b9c0872"`);
    await queryRunner.query(`ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" TYPE character varying(50) USING "listType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" SET DEFAULT 'branch'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" SET DEFAULT 'success'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_bf84e7d58581b81043e6471758"`);
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" TYPE character varying(50) USING "requestType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" SET DEFAULT 'legal'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" TYPE character varying(50) USING "changeType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" SET DEFAULT 'items-added'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" SET DEFAULT 'draft'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_8e174267eca1ff5bfed81a472c"`);
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" TYPE character varying(50) USING "settingType"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" SET DEFAULT 'email-template'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" SET DEFAULT 'connected'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_d2250d244a53b9a236abfdf54d"`);
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "category" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "category" TYPE character varying(50) USING "category"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "category" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" TYPE character varying(50) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" TYPE character varying(50) USING "priority"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" SET DEFAULT 'medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_41b518d43965f3ec6921259f94" ON "it_user_sessions" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_hr_probation_reviews_company_type" ON "hr_probation_reviews" ("companyId", "recordType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5c3040c9014ee7435cdbfddf6a" ON "cpq_config_rules" ("companyId", "type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a4e5c9553604f5d3716b9c0872" ON "cpq_code_lists" ("companyId", "listType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bf84e7d58581b81043e6471758" ON "cpq_workflow_requests" ("companyId", "requestType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e174267eca1ff5bfed81a472c" ON "cpq_notification_prefs" ("companyId", "settingType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d2250d244a53b9a236abfdf54d" ON "cpq_approval_items" ("companyId", "category") `,
    );
    await queryRunner.query(`DROP TYPE "public"."sales_quotations_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."sales_quotations_marginstatus_enum"`);
    await queryRunner.query(`DROP TYPE "public"."quality_rework_items_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."quality_rework_items_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_drivers_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_drivers_licensetype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_routes_routetype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_routes_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_shipments_shipmenttype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_shipments_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_shipments_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_shipments_shipmentmode_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_vehicles_vehicletype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_vehicles_ownershiptype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."logistics_vehicles_fueltype_enum"`);
    await queryRunner.query(
      `DROP TYPE "public"."logistics_delivery_coordinations_transportmethod_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."logistics_delivery_coordinations_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."it_user_sessions_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."core_warehouses_warehousetype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."core_warehouses_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cycle_count_plans_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."adjustment_reasons_reasontype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."adjustment_reasons_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."hr_employees_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."hr_performance_reviews_reviewtype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."hr_performance_reviews_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."tax_masters_taxtype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."tax_masters_taxcategory_enum"`);
    await queryRunner.query(`DROP TYPE "public"."job_cost_sheets_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."fixed_assets_depreciationmethod_enum"`);
    await queryRunner.query(`DROP TYPE "public"."fixed_assets_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cash_flow_transactions_category_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cash_flow_transactions_flowtype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cash_flow_transactions_source_enum"`);
    await queryRunner.query(`DROP TYPE "public"."budgets_budgettype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."budgets_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_config_rules_type_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_config_rules_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_compatibility_entries_severity_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_cross_sell_rules_relationship_enum"`);
    await queryRunner.query(
      `DROP TYPE "public"."cpq_cross_sell_rules_recommendationstrength_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."cpq_recommendations_recommendationtype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_recommendations_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_code_lists_listtype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_integration_sync_logs_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_workflow_requests_requesttype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_quote_versions_list_changetype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_quote_versions_list_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_notification_prefs_settingtype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_integration_endpoints_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_approval_items_category_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_approval_items_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."cpq_approval_items_priority_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_d2250d244a53b9a236abfdf54d"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8e174267eca1ff5bfed81a472c"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_bf84e7d58581b81043e6471758"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a4e5c9553604f5d3716b9c0872"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5c3040c9014ee7435cdbfddf6a"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_hr_probation_reviews_company_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_41b518d43965f3ec6921259f94"`);
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_approval_items_priority_enum" AS ENUM('high', 'low', 'medium', 'urgent')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" TYPE "public"."cpq_approval_items_priority_enum" USING "priority"::text::"public"."cpq_approval_items_priority_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" SET DEFAULT 'medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_approval_items_status_enum" AS ENUM('approved', 'escalated', 'pending', 'rejected')`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" TYPE "public"."cpq_approval_items_status_enum" USING "status"::text::"public"."cpq_approval_items_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_approval_items" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_approval_items_category_enum" AS ENUM('contract', 'discount', 'executive', 'legal', 'proposal', 'quote')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "category" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "category" TYPE "public"."cpq_approval_items_category_enum" USING "category"::text::"public"."cpq_approval_items_category_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_items" ALTER COLUMN "category" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d2250d244a53b9a236abfdf54d" ON "cpq_approval_items" ("companyId", "category") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_integration_endpoints_status_enum" AS ENUM('connected', 'disconnected', 'error')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" TYPE "public"."cpq_integration_endpoints_status_enum" USING "status"::text::"public"."cpq_integration_endpoints_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" SET DEFAULT 'connected'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_endpoints" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_notification_prefs_settingtype_enum" AS ENUM('email-template', 'escalation-rule', 'threshold', 'toggle')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" TYPE "public"."cpq_notification_prefs_settingtype_enum" USING "settingType"::text::"public"."cpq_notification_prefs_settingtype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" SET DEFAULT 'email-template'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_notification_prefs" ALTER COLUMN "settingType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e174267eca1ff5bfed81a472c" ON "cpq_notification_prefs" ("companyId", "settingType") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_quote_versions_list_status_enum" AS ENUM('current', 'draft', 'sent', 'superseded')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" TYPE "public"."cpq_quote_versions_list_status_enum" USING "status"::text::"public"."cpq_quote_versions_list_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" SET DEFAULT 'draft'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_quote_versions_list_changetype_enum" AS ENUM('items-added', 'items-removed', 'price-decrease', 'price-increase', 'terms-updated')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" TYPE "public"."cpq_quote_versions_list_changetype_enum" USING "changeType"::text::"public"."cpq_quote_versions_list_changetype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" SET DEFAULT 'items-added'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_quote_versions_list" ALTER COLUMN "changeType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_workflow_requests_requesttype_enum" AS ENUM('discount', 'executive', 'legal')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" TYPE "public"."cpq_workflow_requests_requesttype_enum" USING "requestType"::text::"public"."cpq_workflow_requests_requesttype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" SET DEFAULT 'legal'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_workflow_requests" ALTER COLUMN "requestType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bf84e7d58581b81043e6471758" ON "cpq_workflow_requests" ("companyId", "requestType") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_integration_sync_logs_status_enum" AS ENUM('error', 'success', 'warning')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" TYPE "public"."cpq_integration_sync_logs_status_enum" USING "status"::text::"public"."cpq_integration_sync_logs_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" SET DEFAULT 'success'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_integration_sync_logs" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_code_lists_listtype_enum" AS ENUM('branch', 'category')`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" TYPE "public"."cpq_code_lists_listtype_enum" USING "listType"::text::"public"."cpq_code_lists_listtype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" SET DEFAULT 'branch'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_code_lists" ALTER COLUMN "listType" SET NOT NULL`);
    await queryRunner.query(
      `CREATE INDEX "IDX_a4e5c9553604f5d3716b9c0872" ON "cpq_code_lists" ("companyId", "listType") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_recommendations_priority_enum" AS ENUM('high', 'low', 'medium')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" TYPE "public"."cpq_recommendations_priority_enum" USING "priority"::text::"public"."cpq_recommendations_priority_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" SET DEFAULT 'medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_recommendations_recommendationtype_enum" AS ENUM('alternative', 'best-match', 'frequently-bought', 'trending', 'upgrade')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" TYPE "public"."cpq_recommendations_recommendationtype_enum" USING "recommendationType"::text::"public"."cpq_recommendations_recommendationtype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" SET DEFAULT 'best-match'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_recommendations" ALTER COLUMN "recommendationType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_cross_sell_rules_recommendationstrength_enum" AS ENUM('medium', 'strong', 'weak')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" TYPE "public"."cpq_cross_sell_rules_recommendationstrength_enum" USING "recommendationStrength"::text::"public"."cpq_cross_sell_rules_recommendationstrength_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" SET DEFAULT 'medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "recommendationStrength" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_cross_sell_rules_relationship_enum" AS ENUM('bundle', 'complement', 'essential', 'upgrade')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" TYPE "public"."cpq_cross_sell_rules_relationship_enum" USING "relationship"::text::"public"."cpq_cross_sell_rules_relationship_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" SET DEFAULT 'complement'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_cross_sell_rules" ALTER COLUMN "relationship" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_compatibility_entries_severity_enum" AS ENUM('critical', 'info', 'warning')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_compatibility_entries" ALTER COLUMN "severity" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_compatibility_entries" ALTER COLUMN "severity" TYPE "public"."cpq_compatibility_entries_severity_enum" USING "severity"::text::"public"."cpq_compatibility_entries_severity_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_compatibility_entries" ALTER COLUMN "severity" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_config_rules_status_enum" AS ENUM('active', 'inactive')`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" TYPE "public"."cpq_config_rules_status_enum" USING "status"::text::"public"."cpq_config_rules_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" SET DEFAULT 'active'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."cpq_config_rules_type_enum" AS ENUM('compatibility', 'constraint', 'dependency', 'pricing')`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" TYPE "public"."cpq_config_rules_type_enum" USING "type"::text::"public"."cpq_config_rules_type_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" SET DEFAULT 'compatibility'`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_config_rules" ALTER COLUMN "type" SET NOT NULL`);
    await queryRunner.query(
      `CREATE INDEX "IDX_5c3040c9014ee7435cdbfddf6a" ON "cpq_config_rules" ("companyId", "type") `,
    );
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "endDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "crm_campaigns" ALTER COLUMN "endDate" TYPE character varying USING "endDate"::text`,
    );
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "endDate" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "startDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "crm_campaigns" ALTER COLUMN "startDate" TYPE character varying USING "startDate"::text`,
    );
    await queryRunner.query(`ALTER TABLE "crm_campaigns" ALTER COLUMN "startDate" DROP NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."budgets_status_enum" AS ENUM('Active', 'Approved', 'Closed', 'Draft', 'Revised', 'Submitted')`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "budgets" ALTER COLUMN "status" TYPE "public"."budgets_status_enum" USING "status"::text::"public"."budgets_status_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "status" SET DEFAULT 'Draft'`);
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."budgets_budgettype_enum" AS ENUM('Capital Budget', 'Cash Budget', 'Master Budget', 'Operating Budget')`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "budgetType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "budgets" ALTER COLUMN "budgetType" TYPE "public"."budgets_budgettype_enum" USING "budgetType"::text::"public"."budgets_budgettype_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "budgets" ALTER COLUMN "budgetType" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."cash_flow_transactions_source_enum" AS ENUM('Actual', 'Budget', 'Forecast')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" TYPE "public"."cash_flow_transactions_source_enum" USING "source"::text::"public"."cash_flow_transactions_source_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" SET DEFAULT 'Actual'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "source" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cash_flow_transactions_flowtype_enum" AS ENUM('Inflow', 'Outflow')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "flowType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "flowType" TYPE "public"."cash_flow_transactions_flowtype_enum" USING "flowType"::text::"public"."cash_flow_transactions_flowtype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "flowType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cash_flow_transactions_category_enum" AS ENUM('Financing Activities', 'Investing Activities', 'Operating Activities')`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "category" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "category" TYPE "public"."cash_flow_transactions_category_enum" USING "category"::text::"public"."cash_flow_transactions_category_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_flow_transactions" ALTER COLUMN "category" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."fixed_assets_status_enum" AS ENUM('Active', 'Disposed', 'Retired', 'Sold', 'Under Maintenance', 'Written Off')`,
    );
    await queryRunner.query(`ALTER TABLE "fixed_assets" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "status" TYPE "public"."fixed_assets_status_enum" USING "status"::text::"public"."fixed_assets_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "fixed_assets" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."fixed_assets_depreciationmethod_enum" AS ENUM('Double Declining Balance', 'Straight Line', 'Sum of Years Digits', 'Units of Production', 'Written Down Value (Reducing Balance)')`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" TYPE "public"."fixed_assets_depreciationmethod_enum" USING "depreciationMethod"::text::"public"."fixed_assets_depreciationmethod_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" SET DEFAULT 'Straight Line'`,
    );
    await queryRunner.query(
      `ALTER TABLE "fixed_assets" ALTER COLUMN "depreciationMethod" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."job_cost_sheets_status_enum" AS ENUM('Approved', 'Closed', 'Draft', 'Revised')`,
    );
    await queryRunner.query(`ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" TYPE "public"."job_cost_sheets_status_enum" USING "status"::text::"public"."job_cost_sheets_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" SET DEFAULT 'Draft'`,
    );
    await queryRunner.query(`ALTER TABLE "job_cost_sheets" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."tax_masters_taxcategory_enum" AS ENUM('Collected Tax', 'Input Tax', 'Output Tax', 'Withholding Tax')`,
    );
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxCategory" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "tax_masters" ALTER COLUMN "taxCategory" TYPE "public"."tax_masters_taxcategory_enum" USING "taxCategory"::text::"public"."tax_masters_taxcategory_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxCategory" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."tax_masters_taxtype_enum" AS ENUM('CESS', 'CGST', 'Customs Duty', 'GST', 'IGST', 'SGST', 'Service Tax', 'TCS', 'TDS', 'VAT')`,
    );
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "tax_masters" ALTER COLUMN "taxType" TYPE "public"."tax_masters_taxtype_enum" USING "taxType"::text::"public"."tax_masters_taxtype_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "tax_masters" ALTER COLUMN "taxType" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "hr_amc_contracts" ALTER COLUMN "endDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_amc_contracts" ALTER COLUMN "endDate" TYPE character varying USING "endDate"::text`,
    );
    await queryRunner.query(`ALTER TABLE "hr_amc_contracts" ALTER COLUMN "endDate" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "hr_amc_contracts" ALTER COLUMN "startDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_amc_contracts" ALTER COLUMN "startDate" TYPE character varying USING "startDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_amc_contracts" ALTER COLUMN "startDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "actualReturnDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "actualReturnDate" TYPE character varying USING "actualReturnDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "actualReturnDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "expectedReturnDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "expectedReturnDate" TYPE character varying USING "expectedReturnDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_allocations" ALTER COLUMN "expectedReturnDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "fulfillmentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "fulfillmentDate" TYPE character varying USING "fulfillmentDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "fulfillmentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "requestDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "requestDate" TYPE character varying USING "requestDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_requests" ALTER COLUMN "requestDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_returns" ALTER COLUMN "assignedDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_returns" ALTER COLUMN "assignedDate" TYPE character varying USING "assignedDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_asset_returns" ALTER COLUMN "assignedDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certificate_requests" ALTER COLUMN "requestDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certificate_requests" ALTER COLUMN "requestDate" TYPE character varying USING "requestDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certificate_requests" ALTER COLUMN "requestDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certification_tracking" ALTER COLUMN "expiryDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certification_tracking" ALTER COLUMN "expiryDate" TYPE character varying USING "expiryDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_certification_tracking" ALTER COLUMN "expiryDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validTo" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validTo" TYPE character varying USING "validTo"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validTo" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validFrom" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validFrom" TYPE character varying USING "validFrom"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "validFrom" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "issueDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "issueDate" TYPE character varying USING "issueDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_compliance_certificates" ALTER COLUMN "issueDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_disciplinary_actions" ALTER COLUMN "incidentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_disciplinary_actions" ALTER COLUMN "incidentDate" TYPE character varying USING "incidentDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_disciplinary_actions" ALTER COLUMN "incidentDate" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "hr_grievances" ALTER COLUMN "incidentDate" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_grievances" ALTER COLUMN "incidentDate" TYPE character varying USING "incidentDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_grievances" ALTER COLUMN "incidentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."hr_performance_reviews_status_enum" AS ENUM('Cancelled', 'Completed', 'HR Review', 'Manager Review', 'Scheduled', 'Self Assessment')`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" TYPE "public"."hr_performance_reviews_status_enum" USING "status"::text::"public"."hr_performance_reviews_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" SET DEFAULT 'Scheduled'`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewDate" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewPeriodTo" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewPeriodFrom" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."hr_performance_reviews_reviewtype_enum" AS ENUM('Appraisal', 'Exit Review', 'Incident Review', 'Performance Review', 'Probation Review', 'Promotion Review')`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" TYPE "public"."hr_performance_reviews_reviewtype_enum" USING "reviewType"::text::"public"."hr_performance_reviews_reviewtype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" SET DEFAULT 'Performance Review'`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_performance_reviews" ALTER COLUMN "reviewNumber" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "reportedDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "reportedDate" TYPE character varying USING "reportedDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "reportedDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "violationDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "violationDate" TYPE character varying USING "violationDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_policy_violations" ALTER COLUMN "violationDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "inquiryStartDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "inquiryStartDate" TYPE character varying USING "inquiryStartDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "inquiryStartDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "filingDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "filingDate" TYPE character varying USING "filingDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "filingDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "incidentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "incidentDate" TYPE character varying USING "incidentDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_posh_complaints" ALTER COLUMN "incidentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "nextMaintenanceDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "nextMaintenanceDate" TYPE character varying USING "nextMaintenanceDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "nextMaintenanceDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "lastMaintenanceDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "lastMaintenanceDate" TYPE character varying USING "lastMaintenanceDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_preventive_maintenance" ALTER COLUMN "lastMaintenanceDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_probation_reviews" ALTER COLUMN "recordType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_hr_probation_reviews_company_type" ON "hr_probation_reviews" ("companyId", "recordType") `,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "duration" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "duration" TYPE character varying USING "duration"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "duration" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "scheduledDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "scheduledDate" TYPE character varying USING "scheduledDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_review_meetings" ALTER COLUMN "scheduledDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_skill_assessments" ALTER COLUMN "assessmentDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_skill_assessments" ALTER COLUMN "assessmentDate" TYPE character varying USING "assessmentDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_skill_assessments" ALTER COLUMN "assessmentDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "endDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "endDate" TYPE character varying USING "endDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "endDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "startDate" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "startDate" TYPE character varying USING "startDate"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_training_schedules" ALTER COLUMN "startDate" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."hr_employees_status_enum" AS ENUM('Active', 'On Leave', 'On Probation', 'Resigned', 'Retired', 'Suspended', 'Terminated')`,
    );
    await queryRunner.query(`ALTER TABLE "hr_employees" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_employees" ALTER COLUMN "status" TYPE "public"."hr_employees_status_enum" USING "status"::text::"public"."hr_employees_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_employees" ALTER COLUMN "status" SET DEFAULT 'On Probation'`,
    );
    await queryRunner.query(`ALTER TABLE "hr_employees" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."adjustment_reasons_status_enum" AS ENUM('Active', 'Inactive')`,
    );
    await queryRunner.query(`ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" TYPE "public"."adjustment_reasons_status_enum" USING "status"::text::"public"."adjustment_reasons_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "adjustment_reasons" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."adjustment_reasons_reasontype_enum" AS ENUM('Both', 'Negative', 'Positive')`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" TYPE "public"."adjustment_reasons_reasontype_enum" USING "reasonType"::text::"public"."adjustment_reasons_reasontype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" SET DEFAULT 'Both'`,
    );
    await queryRunner.query(
      `ALTER TABLE "adjustment_reasons" ALTER COLUMN "reasonType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cycle_count_plans_status_enum" AS ENUM('Cancelled', 'Completed', 'In Progress', 'Scheduled')`,
    );
    await queryRunner.query(`ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" TYPE "public"."cycle_count_plans_status_enum" USING "status"::text::"public"."cycle_count_plans_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" SET DEFAULT 'Scheduled'`,
    );
    await queryRunner.query(`ALTER TABLE "cycle_count_plans" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."core_warehouses_status_enum" AS ENUM('Active', 'Closed', 'Inactive', 'Under Maintenance')`,
    );
    await queryRunner.query(`ALTER TABLE "core_warehouses" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "status" TYPE "public"."core_warehouses_status_enum" USING "status"::text::"public"."core_warehouses_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "core_warehouses" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."core_warehouses_warehousetype_enum" AS ENUM('Branch Warehouse', 'Customer Location', 'Main Warehouse', 'Quarantine', 'Scrap Yard', 'Transit Warehouse', 'Vendor Managed')`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" TYPE "public"."core_warehouses_warehousetype_enum" USING "warehouseType"::text::"public"."core_warehouses_warehousetype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" SET DEFAULT 'Main Warehouse'`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_warehouses" ALTER COLUMN "warehouseType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."it_user_sessions_status_enum" AS ENUM('Active', 'Expired', 'Logged Out', 'Terminated')`,
    );
    await queryRunner.query(`ALTER TABLE "it_user_sessions" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "it_user_sessions" ALTER COLUMN "status" TYPE "public"."it_user_sessions_status_enum" USING "status"::text::"public"."it_user_sessions_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "it_user_sessions" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "it_user_sessions" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE INDEX "IDX_41b518d43965f3ec6921259f94" ON "it_user_sessions" ("status") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_delivery_coordinations_status_enum" AS ENUM('Coordinated', 'Pending', 'Ready', 'Site Informed', 'Transporter Notified')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" TYPE "public"."logistics_delivery_coordinations_status_enum" USING "status"::text::"public"."logistics_delivery_coordinations_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" SET DEFAULT 'Pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_delivery_coordinations_transportmethod_enum" AS ENUM('Courier', 'Own Vehicle', 'Third Party')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" TYPE "public"."logistics_delivery_coordinations_transportmethod_enum" USING "transportMethod"::text::"public"."logistics_delivery_coordinations_transportmethod_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" SET DEFAULT 'Own Vehicle'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "transportMethod" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_fuel_records" ALTER COLUMN "fuelId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "registrationExpiryDate" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "registrationDate" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_vehicles_fueltype_enum" AS ENUM('CNG', 'Diesel', 'Electric', 'Hybrid', 'LPG', 'Petrol')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" TYPE "public"."logistics_vehicles_fueltype_enum" USING "fuelType"::text::"public"."logistics_vehicles_fueltype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" SET DEFAULT 'Diesel'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "fuelType" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_vehicles" ALTER COLUMN "year" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_vehicles_ownershiptype_enum" AS ENUM('Contracted', 'Leased', 'Own', 'Rented')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" TYPE "public"."logistics_vehicles_ownershiptype_enum" USING "ownershipType"::text::"public"."logistics_vehicles_ownershiptype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" SET DEFAULT 'Own'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "ownershipType" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_vehicles_vehicletype_enum" AS ENUM('Bicycle', 'Container', 'Flatbed', 'Motorcycle', 'Pickup', 'Refrigerated', 'Tanker', 'Trailer', 'Truck', 'Van')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" TYPE "public"."logistics_vehicles_vehicletype_enum" USING "vehicleType"::text::"public"."logistics_vehicles_vehicletype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" SET DEFAULT 'Truck'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_vehicles" ALTER COLUMN "vehicleName" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_shipments_shipmentmode_enum" AS ENUM('Air', 'Courier', 'Multimodal', 'Rail', 'Road', 'Sea')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" TYPE "public"."logistics_shipments_shipmentmode_enum" USING "shipmentMode"::text::"public"."logistics_shipments_shipmentmode_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" SET DEFAULT 'Road'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentMode" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_shipments_priority_enum" AS ENUM('High', 'Low', 'Normal', 'Urgent')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" TYPE "public"."logistics_shipments_priority_enum" USING "priority"::text::"public"."logistics_shipments_priority_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" SET DEFAULT 'Normal'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_shipments_status_enum" AS ENUM('Cancelled', 'Confirmed', 'Delivered', 'Dispatched', 'Draft', 'Failed', 'In Transit', 'Out for Delivery', 'Partially Delivered', 'Returned')`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_shipments" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "status" TYPE "public"."logistics_shipments_status_enum" USING "status"::text::"public"."logistics_shipments_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "status" SET DEFAULT 'Draft'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_shipments" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_shipments_shipmenttype_enum" AS ENUM('Customer Delivery', 'Inbound', 'Inter-warehouse', 'Outbound', 'Return', 'Supplier Delivery')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" TYPE "public"."logistics_shipments_shipmenttype_enum" USING "shipmentType"::text::"public"."logistics_shipments_shipmenttype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" SET DEFAULT 'Outbound'`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_shipments" ALTER COLUMN "shipmentType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "estimatedDurationMinutes" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "destinationAddress" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "destinationName" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "originAddress" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "originName" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_routes_status_enum" AS ENUM('Active', 'Blocked', 'Inactive', 'Under Construction')`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "status" TYPE "public"."logistics_routes_status_enum" USING "status"::text::"public"."logistics_routes_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_routes_routetype_enum" AS ENUM('Circular', 'Direct', 'Multi-stop', 'Scheduled')`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" TYPE "public"."logistics_routes_routetype_enum" USING "routeType"::text::"public"."logistics_routes_routetype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" SET DEFAULT 'Direct'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_routes" ALTER COLUMN "routeType" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "experienceYears" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseIssueDate" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_drivers_licensetype_enum" AS ENUM('Heavy Goods Motor Vehicle (HGMV)', 'Heavy Motor Vehicle (HMV)', 'Heavy Passenger Motor Vehicle (HPMV)', 'Light Motor Vehicle (LMV)', 'Motorcycle With Gear (MCWG)', 'Motorcycle Without Gear (MCWOG)')`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseType" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseType" TYPE "public"."logistics_drivers_licensetype_enum" USING "licenseType"::text::"public"."logistics_drivers_licensetype_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "licenseType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "currentAddress" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."logistics_drivers_status_enum" AS ENUM('Active', 'Inactive', 'On Leave', 'On Trip', 'Suspended', 'Terminated')`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_drivers" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "status" TYPE "public"."logistics_drivers_status_enum" USING "status"::text::"public"."logistics_drivers_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "status" SET DEFAULT 'Active'`,
    );
    await queryRunner.query(`ALTER TABLE "logistics_drivers" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "logistics_drivers" ALTER COLUMN "lastName" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "logistics_drivers" ALTER COLUMN "firstName" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."quality_rework_items_status_enum" AS ENUM('Completed', 'In Rework', 'Pending', 'Re-inspection')`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" TYPE "public"."quality_rework_items_status_enum" USING "status"::text::"public"."quality_rework_items_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" SET DEFAULT 'Pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."quality_rework_items_priority_enum" AS ENUM('High', 'Low', 'Medium')`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" TYPE "public"."quality_rework_items_priority_enum" USING "priority"::text::"public"."quality_rework_items_priority_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" SET DEFAULT 'Medium'`,
    );
    await queryRunner.query(
      `ALTER TABLE "quality_rework_items" ALTER COLUMN "priority" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sales_quotations_marginstatus_enum" AS ENUM('critical', 'healthy', 'warning')`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" TYPE "public"."sales_quotations_marginstatus_enum" USING "marginStatus"::text::"public"."sales_quotations_marginstatus_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" SET DEFAULT 'healthy'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "marginStatus" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sales_quotations_status_enum" AS ENUM('accepted', 'converted', 'draft', 'expired', 'rejected', 'sent', 'under_review')`,
    );
    await queryRunner.query(`ALTER TABLE "sales_quotations" ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "status" TYPE "public"."sales_quotations_status_enum" USING "status"::text::"public"."sales_quotations_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_quotations" ALTER COLUMN "status" SET DEFAULT 'draft'`,
    );
    await queryRunner.query(`ALTER TABLE "sales_quotations" ALTER COLUMN "status" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sales_targets" ALTER COLUMN "name" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "support_agent_skills" ALTER COLUMN "agentName" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_agents" ALTER COLUMN "avgResolutionTime" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_agents" ALTER COLUMN "avgResolutionTime" TYPE character varying USING "avgResolutionTime"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_agents" ALTER COLUMN "avgResolutionTime" DROP NOT NULL`,
    );
  }
}
