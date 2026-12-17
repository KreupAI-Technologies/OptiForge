import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PrismaModule } from '../prisma/prisma.module';
import { FinanceModule } from '../finance/finance.module';
import { InventoryModule } from '../inventory/inventory.module';
import { Item } from '../core/entities/item.entity';
import { Warehouse } from '../inventory/entities/warehouse.entity';

// Entities
import { ServiceType } from './entities/service-type.entity';
import { WarrantyTypeEntity } from './entities/warranty-type.entity';
import { KnowledgeBase } from './entities/knowledge-base.entity';
import { SparePart } from './entities/spare-part.entity';
import { KnowledgeFaq } from './entities/knowledge-faq.entity';
import { KnowledgeManual } from './entities/knowledge-manual.entity';
import { ServiceFeedback } from './entities/service-feedback.entity';
import { PartsMovement } from './entities/parts-movement.entity';
import { TroubleshootingGuide } from './entities/troubleshooting-guide.entity';
import { ServiceAnalytics } from './entities/service-analytics.entity';
import { ServiceRequestRecord } from './entities/service-request-record.entity';
import { ServiceRequestEvent } from './entities/service-request-event.entity';
import { SlaPolicy } from './entities/sla-policy.entity';
import { FieldServiceJobRecord } from './entities/field-service-job.entity';
import { Technician } from './entities/technician.entity';
import { WarrantyRecord } from './entities/warranty-record.entity';
import { InstallationRecord } from './entities/installation-record.entity';
import { WarrantyClaimRecord } from './entities/warranty-claim-record.entity';
import { ServiceContractRecord } from './entities/service-contract-record.entity';
import { ServiceInvoiceRecord } from './entities/service-invoice-record.entity';
import { CrmCustomer } from '../crm/entities/crm-customer.entity';
import { Attachment } from '../attachments/entities/attachment.entity';
import { KnowledgeVote } from './entities/knowledge-vote.entity';

// Additive page-backing controllers + services
import {
  AfterSalesFeedbackController,
  AfterSalesPartsController,
  AfterSalesAnalyticsController,
  AfterSalesTroubleshootingController,
  AfterSalesOverviewController,
} from './after-sales-pages.controller';
import { ServiceFeedbackService } from './services/service-feedback.service';
import { PartsMovementService } from './services/parts-movement.service';
import { PartsRequisitionService } from './services/parts-requisition.service';
import { SparePartStockService } from './services/spare-part-stock.service';
import { ServiceAnalyticsService } from './services/service-analytics.service';
import { ServiceReportsService } from './services/service-reports.service';
import { ReportSchedule } from './entities/report-schedule.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { TroubleshootingService } from './services/troubleshooting.service';
import { AfterSalesOverviewService } from './services/after-sales-overview.service';

// Knowledge base (FAQs + Manuals)
import { KnowledgeFaqController } from './knowledge/knowledge-faq.controller';
import { KnowledgeFaqService } from './knowledge/knowledge-faq.service';
import { KnowledgeManualController } from './knowledge/knowledge-manual.controller';
import { KnowledgeManualService } from './knowledge/knowledge-manual.service';
import { KnowledgeArticleController } from './knowledge/knowledge-article.controller';
import { KnowledgeArticleService } from './knowledge/knowledge-article.service';
import { KnowledgeVoteService } from './knowledge/knowledge-vote.service';

// Service Contracts
import { ServiceContractsController } from './service-contracts/service-contracts.controller';
import { ServiceContractsService } from './service-contracts/service-contracts.service';

// Warranties
import { WarrantiesController } from './warranties/warranties.controller';
import { WarrantiesService } from './warranties/warranties.service';

// Service Requests
import { ServiceRequestsController } from './service-requests/service-requests.controller';
import { ServiceRequestsService } from './service-requests/service-requests.service';

// Installations
import { InstallationsController } from './installations/installations.controller';
import { InstallationsService } from './installations/installations.service';

// Field Service
import { FieldServiceController } from './field-service/field-service.controller';
import { FieldServiceService } from './field-service/field-service.service';

// Service Billing
import { ServiceBillingController } from './service-billing/service-billing.controller';
import { ServiceBillingService } from './service-billing/service-billing.service';

// Seeders
import { ServiceTypeSeederService } from './services/service-type-seeder.service';
import { WarrantyTypeSeederService } from './services/warranty-type-seeder.service';
import { AfterSalesService } from './services/after-sales.service';
import { AfterSalesManagementService } from './services/after-sales-management.service';
import { AfterSalesController } from './after-sales.controller';

@Module({
  imports: [
    PrismaModule,
    // EmailService: scheduled after-sales reports are emailed to their recipients.
    NotificationsModule,
    // Service billing raises draft sales invoices through Finance's InvoiceService.
    forwardRef(() => FinanceModule),
    // Requisition issues post stock entries through the inventory ledger.
    forwardRef(() => InventoryModule),
    TypeOrmModule.forFeature([
      ServiceType,
      WarrantyTypeEntity,
      KnowledgeBase,
      SparePart,
      KnowledgeFaq,
      KnowledgeManual,
      ServiceFeedback,
      PartsMovement,
      TroubleshootingGuide,
      ServiceAnalytics,
      ServiceRequestRecord,
      ServiceRequestEvent,
      SlaPolicy,
      FieldServiceJobRecord,
      Technician,
      WarrantyRecord,
      InstallationRecord,
      WarrantyClaimRecord,
      ServiceContractRecord,
      ServiceInvoiceRecord,
      // Read-only: customer details for new service requests.
      CrmCustomer,
      KnowledgeVote,
      ReportSchedule,
      // Manual files live in the attachments store.
      Attachment,
      // Spare parts link to inventory items; issues leave from a warehouse.
      Item,
      Warehouse,
    ]),
  ],
  controllers: [
    AfterSalesFeedbackController,
    AfterSalesPartsController,
    AfterSalesAnalyticsController,
    AfterSalesTroubleshootingController,
    AfterSalesOverviewController,
    ServiceContractsController,
    WarrantiesController,
    ServiceRequestsController,
    InstallationsController,
    FieldServiceController,
    ServiceBillingController,
    KnowledgeFaqController,
    KnowledgeManualController,
    KnowledgeArticleController,
    AfterSalesController,
  ],
  providers: [
    ServiceContractsService,
    WarrantiesService,
    ServiceRequestsService,
    InstallationsService,
    FieldServiceService,
    ServiceBillingService,
    KnowledgeFaqService,
    KnowledgeManualService,
    KnowledgeArticleService,
    KnowledgeVoteService,
    ServiceFeedbackService,
    PartsMovementService,
    PartsRequisitionService,
    SparePartStockService,
    ServiceAnalyticsService,
    ServiceReportsService,
    TroubleshootingService,
    AfterSalesOverviewService,
    ServiceTypeSeederService,
    WarrantyTypeSeederService,
    AfterSalesService,
    AfterSalesManagementService,
  ],
  exports: [
    ServiceContractsService,
    WarrantiesService,
    ServiceRequestsService,
    InstallationsService,
    FieldServiceService,
    ServiceBillingService,
    AfterSalesService,
    AfterSalesManagementService,
  ],
})
export class AfterSalesServiceModule { }
