import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WorkflowEventType } from '../../workflow/events/event-types';
import { SalesOrderForProduction, WorkOrderService } from '../services/work-order.service';

/**
 * When the project team accepts a sales order's handover, production gets a
 * draft work order per order line, so planners start from the order instead
 * of re-keying it. Failures are logged and can be retried from the work order
 * screens (POST production/work-order/from-sales-order/:orderId); they never
 * undo the accepted handover.
 */
@Injectable()
export class SalesHandoverListener {
  private readonly logger = new Logger(SalesHandoverListener.name);

  constructor(private readonly workOrders: WorkOrderService) {}

  @OnEvent(WorkflowEventType.ORDER_HANDOVER_ACCEPTED)
  async onHandoverAccepted(payload: SalesOrderForProduction & { userId?: string }): Promise<void> {
    try {
      const { created, workOrders } = await this.workOrders.createForSalesOrder({
        ...payload,
        createdBy: payload?.createdBy ?? payload?.userId,
      });
      if (created) {
        this.logger.log(
          `Sales order ${payload.orderNumber}: ${workOrders.length} draft work order(s) created`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Work orders for sales order ${payload?.orderNumber ?? payload?.orderId} failed: ${(error as Error).message}`,
      );
    }
  }
}
