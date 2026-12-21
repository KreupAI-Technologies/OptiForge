import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WorkflowEventType, InspectionEventPayload } from '../../workflow/events/event-types';
import { NCRService } from '../services/ncr.service';

/** A rejected inspection raises its non-conformance report, once. */
@Injectable()
export class FailedInspectionNcrListener {
  private readonly logger = new Logger(FailedInspectionNcrListener.name);

  constructor(private readonly ncrs: NCRService) {}

  @OnEvent(WorkflowEventType.INSPECTION_FAILED, { async: true })
  async onFailed(payload: InspectionEventPayload): Promise<void> {
    if (!payload?.inspectionId || !payload.inspectionNumber) return;
    try {
      const { ncr, created } = await this.ncrs.raiseForFailedInspection(payload);
      if (created)
        this.logger.log(
          `${ncr.ncrNumber} raised for failed inspection ${payload.inspectionNumber}`,
        );
    } catch (e) {
      this.logger.error(
        `No NCR for failed inspection ${payload.inspectionNumber}: ${(e as Error).message}`,
      );
    }
  }
}
