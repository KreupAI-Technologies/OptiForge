import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { TenantJob } from '../../../common/jobs/tenant-job';
import { WorkOrderStockService } from '../services/work-order-stock.service';

/**
 * The 'workflow' queue's jobs: the stock a work order moves as it is
 * created, released and completed (see WorkOrderStockService).
 */
@Processor('workflow')
export class WorkflowProcessor {
  private readonly logger = new Logger(WorkflowProcessor.name);

  constructor(private readonly workOrderStock: WorkOrderStockService) {}

  /** Holds the work order's components (its own lines and warehouses). */
  @Process('reserve-materials-for-work-order')
  @TenantJob()
  async reserveMaterials(job: Job): Promise<void> {
    const { workOrderId, workOrderNumber, userId } = job.data;
    const r = await this.workOrderStock.reserve(workOrderId, userId || 'system');
    this.logger.log(
      `WO ${workOrderNumber}: ${r.reserved.length} component(s) held, ${r.shortages.length} short`,
    );
  }

  /** Issues the work order's components when it is released. */
  @Process('issue-materials-for-work-order')
  @TenantJob()
  async issueMaterials(job: Job): Promise<void> {
    const { workOrderId, workOrderNumber, userId } = job.data;
    const r = await this.workOrderStock.issue(workOrderId, userId || 'system');
    this.logger.log(
      `WO ${workOrderNumber}: issued in ${r.posted.join(', ') || 'nothing'}${r.failed.length ? `; not issued ${r.failed.join(', ')}` : ''}`,
    );
  }

  /** Receives a completed work order's good output at the issued material cost. */
  @Process('receive-finished-goods')
  @TenantJob()
  async receiveFinishedGoods(job: Job): Promise<void> {
    const { workOrderId, workOrderNumber, userId } = job.data;
    const r = await this.workOrderStock.receive(workOrderId, userId || 'system');
    this.logger.log(
      `WO ${workOrderNumber}: ${r.entryNumber ? `received in ${r.entryNumber}` : `no receipt (${r.skipped})`}`,
    );
  }
}
