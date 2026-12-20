import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkflowModule } from '../workflow/workflow.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogger } from '../../common/logging/audit-logger.service';
import { NotificationsModule } from '../notifications/notifications.module';

// Entities
import {
  Warehouse,
  StockLocation,
  StockEntry,
  StockEntryLine,
  StockBalance,
  StockTransfer,
  StockTransferLine,
  StockAdjustment,
  StockAdjustmentLine,
  SerialNumber,
  BatchNumber,
  AdjustmentReason,
  CycleCountPlan,
  CycleCountItem,
  AutoReplenishmentConfig,
  ReorderRule,
  ReplenishmentRequest,
  WarehouseTask,
  WarehouseBinStock,
} from './entities';

// Controllers
import {
  WarehouseController,
  StockLocationController,
  StockEntryController,
  StockBalanceController,
  StockTransferController,
  StockAdjustmentController,
  SerialNumberController,
  BatchNumberController,
  ReorderManagementController,
  CycleCountController,
} from './controllers';

// Services
import {
  WarehouseService,
  StockLocationService,
  StockEntryService,
  StockBalanceService,
  StockTransferService,
  StockAdjustmentService,
  SerialNumberService,
  BatchNumberService,
  WarehouseSeederService,
  StockLocationSeederService,
  AdjustmentReasonSeederService,
  StockValuationService,
  InventoryAnalyticsService,
  CycleCountService,
} from './services';
import { ReorderManagementService } from './services/reorder-management.service';
import { AdjustmentReasonController } from './controllers/adjustment-reason.controller';
import { AdjustmentReasonService } from './services/adjustment-reason.service';
import { InventoryAnalyticsController } from './controllers/inventory-analytics.controller';
import { InventoryPolicyController } from './controllers/inventory-policy.controller';
import { InventoryPolicyService } from './services/inventory-policy.service';
import { KittingController } from './controllers/kitting.controller';
import { KittingService } from './services/kitting.service';
import { Item } from '../core/entities/item.entity';
import { ReplenishmentController } from './controllers/replenishment.controller';
import { ReplenishmentService } from './services/replenishment.service';
import { LowStockAlertService } from './services/low-stock-alert.service';
import { AutoReplenishmentService } from './services/auto-replenishment.service';
import { AutoReplenishmentRun } from './entities/auto-replenishment-run.entity';
import { BarcodeController } from './controllers/barcode.controller';
import { BarcodeService } from './services/barcode.service';

import { StockMovementOutboxController } from './outbox/stock-movement-outbox.controller';
import { StockMovementOutboxService } from './outbox/stock-movement-outbox.service';
import { StockMovementOutboxEntry } from './outbox/stock-movement-outbox.entity';
import { WarehouseTaskController } from './controllers/warehouse-task.controller';
import { WarehouseTaskService } from './services/warehouse-task.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Warehouse,
      StockEntry,
      StockEntryLine,
      StockBalance,
      StockLocation,
      StockTransfer,
      StockTransferLine,
      StockAdjustment,
      StockAdjustmentLine,
      SerialNumber,
      BatchNumber,
      AdjustmentReason,
      CycleCountPlan,
      CycleCountItem,
      AutoReplenishmentConfig,
      AutoReplenishmentRun,
      ReorderRule,
      ReplenishmentRequest,
      WarehouseTask,
      WarehouseBinStock,
      StockMovementOutboxEntry,
      Item,
    ]),
    forwardRef(() => WorkflowModule),
    PrismaModule,
    NotificationsModule,
  ],
  controllers: [
    StockMovementOutboxController,
    WarehouseController,
    StockLocationController,
    StockEntryController,
    StockBalanceController,
    StockTransferController,
    AdjustmentReasonController,
    StockAdjustmentController,
    SerialNumberController,
    BatchNumberController,
    ReorderManagementController,
    CycleCountController,
    InventoryAnalyticsController,
    InventoryPolicyController,
    KittingController,
    ReplenishmentController,
    BarcodeController,
    WarehouseTaskController,
  ],
  providers: [
    StockMovementOutboxService,
    InventoryPolicyService,
    KittingService,
    WarehouseService,
    StockLocationService,
    StockEntryService,
    StockBalanceService,
    StockTransferService,
    StockAdjustmentService,
    SerialNumberService,
    BatchNumberService,
    ReorderManagementService,
    WarehouseSeederService,
    StockLocationSeederService,
    AdjustmentReasonSeederService,
    AdjustmentReasonService,
    StockValuationService,
    InventoryAnalyticsService,
    CycleCountService,
    ReplenishmentService,
    LowStockAlertService,
    AutoReplenishmentService,
    BarcodeService,
    WarehouseTaskService,
    AuditLogger,
  ],
  exports: [
    StockMovementOutboxService,
    WarehouseService,
    StockLocationService,
    StockEntryService,
    StockBalanceService,
    StockTransferService,
    StockAdjustmentService,
    SerialNumberService,
    BatchNumberService,
    ReorderManagementService,
    WarehouseSeederService,
    StockLocationSeederService,
    AdjustmentReasonSeederService,
    StockValuationService,
    InventoryAnalyticsService,
    CycleCountService,
    WarehouseTaskService,
  ],
})
export class InventoryModule { }
