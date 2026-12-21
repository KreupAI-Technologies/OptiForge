import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import {
  WorkflowEventType,
  StockEventPayload,
  PurchaseOrderEventPayload,
  GoodsReceiptEventPayload,
  InspectionEventPayload,
} from '../events/event-types';
import { EventBusService } from './event-bus.service';
import { NotificationService } from './notification.service';

@Injectable()
export class ProcurementInventoryWorkflowService {
  private readonly logger = new Logger(ProcurementInventoryWorkflowService.name);

  constructor(
    private readonly eventBus: EventBusService,
    private readonly notificationService: NotificationService,
    @InjectQueue('workflow') private readonly workflowQueue: Queue,
  ) {}

  /**
   * When stock is low, tell procurement and the warehouse. Requisitions come
   * from auto-replenishment (inventory AutoReplenishmentService).
   */
  @OnEvent(WorkflowEventType.STOCK_LOW)
  async handleStockLow(payload: StockEventPayload): Promise<void> {
    this.logger.log(`Handling stock low: ${payload.itemCode} - ${payload.itemName}`);

    try {
      // Notify procurement team
      await this.notificationService.notifyTeam('procurement', {
        title: 'Low Stock Alert',
        message: `${payload.itemName} (${payload.itemCode}) is below reorder level at ${payload.warehouseName}. Current: ${payload.currentStock}, Reorder Level: ${payload.reorderLevel}`,
        priority: 'high',
        data: { itemId: payload.itemId, warehouseId: payload.warehouseId },
      });

      // Notify warehouse team
      await this.notificationService.notifyTeam('warehouse', {
        title: 'Stock Low Warning',
        message: `${payload.itemName} stock is low at ${payload.warehouseName}. Real-time auto-replenishment raises a requisition when one covers this item.`,
        priority: 'normal',
        data: { itemId: payload.itemId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle stock low: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * When stock is out, escalate and notify production
   */
  @OnEvent(WorkflowEventType.STOCK_OUT)
  async handleStockOut(payload: StockEventPayload): Promise<void> {
    this.logger.log(`Handling stock out: ${payload.itemCode} - ${payload.itemName}`);

    try {
      // Notify all relevant teams with high priority
      await this.notificationService.notifyTeam('procurement', {
        title: 'URGENT: Stock Out',
        message: `${payload.itemName} (${payload.itemCode}) is OUT OF STOCK at ${payload.warehouseName}. Immediate action required.`,
        priority: 'urgent',
        data: { itemId: payload.itemId, warehouseId: payload.warehouseId },
      });

      await this.notificationService.notifyTeam('production_planning', {
        title: 'URGENT: Material Stock Out',
        message: `${payload.itemName} is out of stock. Production may be affected.`,
        priority: 'urgent',
        data: { itemId: payload.itemId },
      });

      await this.notificationService.notifyTeam('management', {
        title: 'Stock Out Alert',
        message: `Critical: ${payload.itemName} (${payload.itemCode}) is out of stock at ${payload.warehouseName}.`,
        priority: 'high',
        data: { itemId: payload.itemId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle stock out: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * When a purchase order is sent to the vendor it is a firm order: tell the
   * warehouse a delivery is coming and finance a payable is on the way. This
   * used to listen for "created" (a draft, maybe never approved) and queue
   * send-to-vendor / delivery-tracking jobs that no processor handled.
   */
  @OnEvent(WorkflowEventType.PURCHASE_ORDER_SENT)
  async handlePurchaseOrderSent(payload: PurchaseOrderEventPayload): Promise<void> {
    this.logger.log(`Handling purchase order sent: ${payload.poNumber}`);
    const when = payload.expectedDeliveryDate ? new Date(payload.expectedDeliveryDate) : null;
    const due = when && !isNaN(+when) ? when.toISOString().slice(0, 10) : 'not set';
    try {
      await this.notificationService.notifyTeam('warehouse', {
        title: 'Incoming Purchase Order',
        message: `PO ${payload.poNumber} placed with ${payload.vendorName}. Expected delivery: ${due}`,
        priority: 'normal',
        data: { purchaseOrderId: payload.purchaseOrderId },
      });
      await this.notificationService.notifyTeam('finance', {
        title: 'Purchase Order Placed',
        message: `PO ${payload.poNumber} sent to ${payload.vendorName}. Amount: ${payload.totalAmount}`,
        priority: 'normal',
        data: { purchaseOrderId: payload.purchaseOrderId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle purchase order sent: ${error.message}`, error.stack);
    }
  }

  /**
   * Goods received: tell procurement, and quality when lines need inspection.
   * Stock moves when the GRN is posted to inventory; PO quantities move when
   * the GRN is raised against the order (GoodsReceiptService).
   */
  @OnEvent(WorkflowEventType.GOODS_RECEIVED)
  async handleGoodsReceived(payload: GoodsReceiptEventPayload): Promise<void> {
    this.logger.log(`Handling goods received: ${payload.receiptNumber}`);

    try {
      // Notify procurement team
      await this.notificationService.notifyTeam('procurement', {
        title: 'Goods Received',
        message: `Receipt ${payload.receiptNumber} for PO ${payload.poNumber} recorded.`,
        priority: 'normal',
        data: { receiptId: payload.receiptId, purchaseOrderId: payload.purchaseOrderId },
      });

      // Notify quality team if any items need inspection
      const itemsNeedingInspection = payload.items.filter((i) => i.inspectionRequired);
      if (itemsNeedingInspection.length > 0) {
        await this.notificationService.notifyTeam('quality', {
          title: 'Inspection Required',
          message: `${itemsNeedingInspection.length} item(s) from receipt ${payload.receiptNumber} require quality inspection.`,
          priority: 'high',
          data: { receiptId: payload.receiptId },
        });
      }
    } catch (error) {
      this.logger.error(`Failed to handle goods received: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Inspection passed: tell the warehouse.
   */
  @OnEvent(WorkflowEventType.INSPECTION_PASSED)
  async handleInspectionPassed(payload: InspectionEventPayload): Promise<void> {
    this.logger.log(`Handling inspection passed: ${payload.inspectionNumber}`);

    try {
      // Notify warehouse team
      await this.notificationService.notifyTeam('warehouse', {
        title: 'Inspection Passed',
        message: `${payload.itemName} (Qty: ${payload.quantity}) passed inspection ${payload.inspectionNumber}.`,
        priority: 'normal',
        data: { inspectionId: payload.inspectionId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle inspection passed: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Inspection failed: tell procurement (for receipts) and quality.
   */
  @OnEvent(WorkflowEventType.INSPECTION_FAILED)
  async handleInspectionFailed(payload: InspectionEventPayload): Promise<void> {
    this.logger.log(`Handling inspection failed: ${payload.inspectionNumber}`);

    try {
      // If from goods receipt, notify procurement for vendor action
      if (payload.referenceType === 'goods_receipt') {
        await this.notificationService.notifyTeam('procurement', {
          title: 'Inspection Failed - Vendor Action Required',
          message: `${payload.itemName} failed inspection ${payload.inspectionNumber}. An NCR is raised for it; take the vendor action there.`,
          priority: 'high',
          data: { inspectionId: payload.inspectionId, referenceId: payload.referenceId },
        });
      }

      // Notify quality team
      await this.notificationService.notifyTeam('quality', {
        title: 'Inspection Failed',
        message: `${payload.itemName} (Qty: ${payload.quantity}) failed inspection ${payload.inspectionNumber}. An NCR is raised for it.`,
        priority: 'high',
        data: { inspectionId: payload.inspectionId },
      });

      // Notify warehouse team
      await this.notificationService.notifyTeam('warehouse', {
        title: 'Inspection failed: hold the material',
        message: `${payload.itemName} (Qty: ${payload.quantity}) failed inspection ${payload.inspectionNumber}. Keep it apart until quality decides.`,
        priority: 'normal',
        data: { inspectionId: payload.inspectionId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle inspection failed: ${error.message}`, error.stack);
      throw error;
    }
  }
}
