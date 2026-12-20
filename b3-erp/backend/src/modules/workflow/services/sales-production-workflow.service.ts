import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import {
  WorkflowEventType,
  OrderEventPayload,
  RFPEventPayload,
  WorkOrderEventPayload,
} from '../events/event-types';
import { EventBusService } from './event-bus.service';
import { NotificationService } from './notification.service';

@Injectable()
export class SalesProductionWorkflowService {
  private readonly logger = new Logger(SalesProductionWorkflowService.name);

  constructor(
    private readonly eventBus: EventBusService,
    private readonly notificationService: NotificationService,
    @InjectQueue('workflow') private readonly workflowQueue: Queue,
  ) { }

  /**
   * An approved RFP is our response cleared internally; it still has to be
   * submitted to the customer. The sales order is raised only when the bid
   * is won (RFPService.markWon), never on approval.
   */
  @OnEvent(WorkflowEventType.RFP_APPROVED)
  async handleRFPApproved(payload: RFPEventPayload): Promise<void> {
    try {
      await this.notificationService.notifyTeam('sales', {
        title: 'RFP response approved',
        message: `The response to RFP ${payload.rfpNumber} for ${payload.customerName} is approved and can be submitted to the customer.`,
        priority: 'normal',
        data: { rfpId: payload.rfpId, rfpNumber: payload.rfpNumber },
      });
    } catch (error) {
      this.logger.error(`Failed to handle RFP approved: ${error.message}`, error.stack);
    }
  }

  /**
   * A confirmed order is announced to production and the warehouse. Its
   * project and work orders come from the sales handover (accepted handover
   * -> project, production SalesHandoverListener -> work orders). This used
   * to create a project with no customer or budget on every confirmation and
   * queue work-order and availability jobs that failed on missing lines.
   */
  @OnEvent(WorkflowEventType.ORDER_CONFIRMED)
  async handleOrderConfirmed(payload: OrderEventPayload): Promise<void> {
    try {
      for (const team of ['production', 'warehouse']) {
        await this.notificationService.notifyTeam(team, {
          title: 'Sales order confirmed',
          message: `Order ${payload.orderNumber} is confirmed. Work orders follow once its handover is accepted.`,
          priority: 'normal',
          data: { orderId: payload.orderId, orderNumber: payload.orderNumber },
        });
      }
    } catch (error) {
      this.logger.error(`Failed to handle order confirmed: ${error.message}`, error.stack);
    }
  }

  /**
   * When a work order is created, reserve materials from inventory
   */
  @OnEvent(WorkflowEventType.WORK_ORDER_CREATED)
  async handleWorkOrderCreated(payload: WorkOrderEventPayload): Promise<void> {
    this.logger.log(`Handling work order created: ${payload.workOrderNumber}`);

    try {
      // Queue job to reserve materials
      await this.workflowQueue.add('reserve-materials-for-work-order', {
        workOrderId: payload.workOrderId,
        workOrderNumber: payload.workOrderNumber,
        itemId: payload.itemId,
        itemName: payload.itemName,
        quantity: payload.quantity,
        materials: payload.materials,
        plannedStartDate: payload.plannedStartDate,
        userId: payload.userId,
      });

      // Notify shop floor
      await this.notificationService.notifyTeam('shop_floor', {
        title: 'New Work Order Created',
        message: `Work Order ${payload.workOrderNumber} created for ${payload.itemName} (Qty: ${payload.quantity})`,
        priority: payload.priority === 'urgent' ? 'high' : 'normal',
        data: { workOrderId: payload.workOrderId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle work order created: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * When a work order is released, consume reserved materials
   */
  @OnEvent(WorkflowEventType.WORK_ORDER_RELEASED)
  async handleWorkOrderReleased(payload: WorkOrderEventPayload): Promise<void> {
    this.logger.log(`Handling work order released: ${payload.workOrderNumber}`);

    try {
      // Issue the order's components (WorkOrderStockService)
      await this.workflowQueue.add('issue-materials-for-work-order', {
        workOrderId: payload.workOrderId,
        workOrderNumber: payload.workOrderNumber,
        materials: payload.materials,
        userId: payload.userId,
      });

      // Notify shop floor operators
      await this.notificationService.notifyTeam('shop_floor', {
        title: 'Work Order Released',
        message: `Work Order ${payload.workOrderNumber} released. Its components are being issued from stock.`,
        priority: payload.priority === 'urgent' ? 'high' : 'normal',
        data: { workOrderId: payload.workOrderId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle work order released: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * When a work order is completed, update inventory and check order completion
   */
  @OnEvent(WorkflowEventType.WORK_ORDER_COMPLETED)
  async handleWorkOrderCompleted(payload: WorkOrderEventPayload): Promise<void> {
    this.logger.log(`Handling work order completed: ${payload.workOrderNumber}`);

    try {
      // Receive the good output into the finished-goods warehouse (WorkOrderStockService)
      await this.workflowQueue.add('receive-finished-goods', {
        workOrderId: payload.workOrderId,
        workOrderNumber: payload.workOrderNumber,
        itemId: payload.itemId,
        itemName: payload.itemName,
        quantity: payload.quantity,
        userId: payload.userId,
      });

      // Notify quality team
      await this.notificationService.notifyTeam('quality', {
        title: 'Production complete',
        message: `Work Order ${payload.workOrderNumber} completed: ${payload.quantity} ${payload.unit} of ${payload.itemName}. Inspect the output if this item needs it.`,
        priority: 'high',
        data: { workOrderId: payload.workOrderId },
      });

      // Notify production planning
      await this.notificationService.notifyTeam('production_planning', {
        title: 'Work Order Completed',
        message: `Work Order ${payload.workOrderNumber} completed. ${payload.quantity} ${payload.unit} of ${payload.itemName} produced.`,
        priority: 'normal',
        data: { workOrderId: payload.workOrderId },
      });
    } catch (error) {
      this.logger.error(`Failed to handle work order completed: ${error.message}`, error.stack);
      throw error;
    }
  }

}
