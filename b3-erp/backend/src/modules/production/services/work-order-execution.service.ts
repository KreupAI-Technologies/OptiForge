import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { WorkOrder } from '../entities/work-order.entity';
import { Routing } from '../entities/routing.entity';
import { ProductionEntry } from '../entities/production-entry.entity';
import { DowntimeRecord } from '../entities/downtime-record.entity';
import { Inspection } from '../../quality/entities/inspection.entity';
import { NonConformance } from '../../quality/entities/non-conformance.entity';
import { buildExecution } from './work-order-execution';

/** Loads a work order's execution records (see work-order-execution.ts). */
@Injectable()
export class WorkOrderExecutionService {
  constructor(private readonly dataSource: DataSource) {}

  async forWorkOrder(id: string) {
    const wo = await this.dataSource.getRepository(WorkOrder).findOne({ where: { id } });
    if (!wo) throw new NotFoundException(`Work order ${id} not found`);
    const [routing, entries, downtime, inspections, ncrs] = await Promise.all([
      wo.routingId
        ? this.dataSource.getRepository(Routing).findOne({ where: { id: wo.routingId } })
        : Promise.resolve(null),
      this.dataSource.getRepository(ProductionEntry).find({ where: { workOrderId: id } }),
      this.dataSource.getRepository(DowntimeRecord).find({ where: { workOrderId: id } }),
      this.dataSource.getRepository(Inspection).find({ where: { workOrderId: id } }),
      this.dataSource.getRepository(NonConformance).find({ where: { workOrderId: id } }),
    ]);
    return {
      workOrderId: id,
      routing: routing
        ? { id: routing.id, code: routing.routingCode, name: routing.routingName }
        : null,
      ...buildExecution(
        wo as any,
        (routing?.operations ?? []) as any,
        entries as any,
        downtime as any,
        inspections as any,
        ncrs as any,
      ),
    };
  }
}
