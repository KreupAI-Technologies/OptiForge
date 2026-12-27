import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

// Entities
import { OrderTracking } from './entities/order-tracking.entity';
import { WorkflowDefinition } from './entities/workflow-definition.entity';
import { WorkflowInstance } from './entities/workflow-instance.entity';
import { WorkflowStep } from './entities/workflow-step.entity';
import { WorkflowHistory } from './entities/workflow-history.entity';
import { AutomationRule } from './entities/automation-rule.entity';
import { AutomationRun } from './entities/automation-run.entity';
import { PendingApprovalItem } from './entities/pending-approval-item.entity';
import { WorkflowConfigTemplate } from './entities/workflow-config-template.entity';
import { WorkflowBuilderGraph } from './entities/workflow-builder-graph.entity';

// New workflow engine entities
import {
  ProjectPhase,
  PhaseTransition,
  WorkflowDocument,
  WorkflowApproval,
  ApprovalStep,
  ApprovalComment,
  InboxMark,
  QualityGate,
  QualityGateItem,
  Defect,
  WorkflowRule,
  NotificationTemplate,
  NotificationPreference,
} from './entities';

// Import other modules for processor dependencies
import { ProductionModule } from '../production/production.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProjectManagementModule } from '../project-management/project-management.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { User } from '../it-admin/entities/user.entity';
import { SalesModule } from '../sales/sales.module';
import { QualityModule } from '../quality/quality.module';

// Services
import {
  EventBusService,
  NotificationService,
  OrderTrackingService,
  SalesProductionWorkflowService,
  ProcurementInventoryWorkflowService,
  StateMachineService,
  RuleEngineService,
  DocumentService,
  ApprovalService,
  QualityGateService,
} from './services';
import { WorkflowRepositoryService } from './services/workflow-repository.service';
import { WorkflowSeederService } from './services/workflow-seeder.service';
import { WorkflowTemplateService } from './services/workflow-template.service';
import { SLAService } from './services/sla.service';
import { WorkflowAnalyticsService } from './services/workflow-analytics.service';
import { UserTaskService } from './services/user-task.service';
import { InboxService } from './services/inbox.service';

// Controllers
import { OrderTrackingController } from './controllers/order-tracking.controller';
import { WorkflowRepositoryController } from './controllers/workflow-repository.controller';
import { WorkflowController } from './controllers/workflow.controller';
import { WorkflowLogicController } from './controllers/workflow-logic.controller';
import { WorkflowLogicService } from './services/workflow-logic.service';
import { PhaseManagementController } from './controllers/phase-management.controller';
import { DocumentController } from './controllers/document.controller';
import { ApprovalController } from './controllers/approval.controller';
import { NotificationController } from './controllers/notification.controller';
import { QualityGateController } from './controllers/quality-gate.controller';
import { AnalyticsController } from './controllers/analytics.controller';
import { WorkflowTemplateController } from './controllers/workflow-template.controller';
import { WorkflowAnalyticsController } from './controllers/workflow-analytics.controller';
import { UserTaskController } from './controllers/user-task.controller';
import { InboxController } from './controllers/inbox.controller';
import { AutomationRuleController } from './controllers/automation-rule.controller';
import { PendingApprovalItemController } from './controllers/pending-approval-item.controller';
import { WorkflowConfigTemplateController } from './controllers/workflow-config-template.controller';
import { WorkflowBuilderGraphController } from './controllers/workflow-builder-graph.controller';
import { WorkflowBuilderGraphService } from './services/workflow-builder-graph.service';
import { AutomationRuleService } from './services/automation-rule.service';
import { AutomationRunnerService } from './services/automation-runner.service';
import { PendingApprovalItemService } from './services/pending-approval-item.service';
import { WorkflowConfigTemplateService } from './services/workflow-config-template.service';
import { AnalyticsService } from './services/analytics.service';
import { Project } from '../project/entities/project.entity';
import { ProjectService } from '../project-management/project.service';
import { ProjectController } from '../project-management/project.controller';
import { BOQ } from '../project/entities/boq.entity';
import { BOQItem } from '../project/entities/boq-item.entity';
import { BOQService } from '../project-management/services/boq.service';
import { BOQController } from '../project-management/controllers/boq.controller';

// Processors
// Processors
import { WorkflowProcessor, NotificationProcessor } from './processors';
import { WorkOrderStockService } from './services/work-order-stock.service';

// Listeners
import { WorkflowEventListener } from './listeners/workflow-event.listener';
import { WorkflowGateway } from './gateways/workflow.gateway';
import { AttachmentsModule } from '../attachments/attachments.module';

@Module({
  imports: [
    // Event Emitter for event-driven architecture
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      newListener: false,
      removeListener: false,
      maxListeners: 20,
      verboseMemoryLeak: true,
      ignoreErrors: false,
    }),

    ScheduleModule.forRoot(),

    // Database entities
    TypeOrmModule.forFeature([
      User,
      OrderTracking,
      WorkflowDefinition,
      WorkflowInstance,
      WorkflowStep,
      WorkflowHistory,
      // New workflow engine entities
      ProjectPhase,
      PhaseTransition,
      WorkflowDocument,
      WorkflowApproval,
      ApprovalStep,
      ApprovalComment,
      InboxMark,
      QualityGate,
      QualityGateItem,
      Defect,
      WorkflowRule,
      NotificationTemplate,
      NotificationPreference,
      Project,
      BOQ,
      BOQItem,
      AutomationRule,
      AutomationRun,
      PendingApprovalItem,
      WorkflowConfigTemplate,
      WorkflowBuilderGraph,
    ]),

    // Bull queues for async job processing
    BullModule.registerQueue(
      {
        name: 'workflow',
        defaultJobOptions: {
          removeOnComplete: true,
          removeOnFail: 5000, // kept for inspection and retry (GET /admin/jobs)
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      },
      {
        name: 'notifications',
        defaultJobOptions: {
          removeOnComplete: true,
          removeOnFail: 5000, // kept for inspection and retry (GET /admin/jobs)
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 1000,
          },
        },
      },
    ),

    // Import other modules with forwardRef to resolve circular dependencies
    forwardRef(() => ProductionModule),
    forwardRef(() => InventoryModule),
    forwardRef(() => QualityModule),
    ProjectManagementModule,
    NotificationsModule,
    AttachmentsModule,
    forwardRef(() => SalesModule),
  ],
  controllers: [
    WorkflowLogicController,
    OrderTrackingController,
    WorkflowRepositoryController,
    WorkflowController,
    PhaseManagementController,
    DocumentController,
    ApprovalController,
    NotificationController,
    QualityGateController,
    AnalyticsController,
    WorkflowTemplateController,
    WorkflowAnalyticsController,
    UserTaskController,
    InboxController,
    AutomationRuleController,
    PendingApprovalItemController,
    WorkflowConfigTemplateController,
    WorkflowBuilderGraphController,
  ],
  providers: [
    WorkflowLogicService,
    // Core services
    EventBusService,
    NotificationService,
    OrderTrackingService,
    WorkflowRepositoryService,
    WorkflowSeederService,

    // Workflow orchestration services
    SalesProductionWorkflowService,
    ProcurementInventoryWorkflowService,
    StateMachineService, // New state machine service
    RuleEngineService,
    DocumentService,
    ApprovalService,
    QualityGateService,
    AnalyticsService,

    // Queue processors
    WorkflowProcessor,
    WorkOrderStockService,
    NotificationProcessor,

    // Additional services
    WorkflowTemplateService,
    SLAService,
    WorkflowAnalyticsService,
    WorkflowEventListener,
    WorkflowGateway,
    UserTaskService,
    InboxService,
    AutomationRuleService,
    AutomationRunnerService,
    PendingApprovalItemService,
    WorkflowConfigTemplateService,
    WorkflowBuilderGraphService,
  ],
  exports: [
    ApprovalService,
    EventBusService,
    NotificationService,
    OrderTrackingService,
    WorkflowRepositoryService,
    SalesProductionWorkflowService,
    ProcurementInventoryWorkflowService,
    StateMachineService,
    WorkflowTemplateService,
    SLAService,
    WorkflowAnalyticsService,
  ],
})
export class WorkflowModule {}
