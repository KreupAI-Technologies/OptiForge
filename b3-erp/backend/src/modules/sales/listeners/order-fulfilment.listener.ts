import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { OrderService } from '../services/order.service';
import {
  WorkflowEventType,
  WorkOrderEventPayload,
  ShipmentEventPayload,
} from '../../workflow/events/event-types';

/**
 * Moves sales orders on when production or logistics report progress on them,
 * so the order pages agree with the shop floor without anyone re-keying it.
 */
@Injectable()
export class OrderFulfilmentListener {
  private readonly logger = new Logger(OrderFulfilmentListener.name);

  constructor(private readonly orders: OrderService) {}

  @OnEvent(WorkflowEventType.WORK_ORDER_STARTED)
  async onWorkOrderStarted(payload: WorkOrderEventPayload): Promise<void> {
    await this.sync(payload?.orderId, 'start-production');
  }

  @OnEvent(WorkflowEventType.SHIPMENT_DISPATCHED)
  async onShipmentDispatched(payload: ShipmentEventPayload): Promise<void> {
    await this.sync(payload?.orderId, 'ship');
  }

  @OnEvent(WorkflowEventType.SHIPMENT_DELIVERED)
  async onShipmentDelivered(payload: ShipmentEventPayload): Promise<void> {
    await this.sync(payload?.orderId, 'deliver');
  }

  private async sync(orderId: string | undefined, step: 'start-production' | 'ship' | 'deliver') {
    try {
      await this.orders.syncFromEvent(orderId, step);
    } catch (error) {
      this.logger.error(`Order ${orderId} ${step} sync failed: ${(error as Error).message}`);
    }
  }
}
