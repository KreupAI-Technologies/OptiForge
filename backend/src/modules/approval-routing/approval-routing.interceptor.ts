import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, from, mergeMap } from 'rxjs';
import { takeRecordChanges } from '../../common/approvals/approval-watch';
import { TenantContext } from '../../common/tenancy/tenant-context';
import { ApprovalRoutingService } from './approval-routing.service';

/**
 * After a request that changed records: opens a request in the workflow inbox for
 * each one that now waits for approval, and closes those that were decided.
 * It runs before the answer is sent, so the inbox is right when the screen reloads.
 */
@Injectable()
export class ApprovalRoutingInterceptor implements NestInterceptor {
  constructor(private readonly routing: ApprovalRoutingService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }
    const method = context.switchToHttp().getRequest().method;
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next.handle();
    }
    return next.handle().pipe(mergeMap((body) => from(this.flush().then(() => body))));
  }

  private async flush(): Promise<void> {
    const ctx = TenantContext.current();
    if (ctx) {
      await this.routing.syncChanges(takeRecordChanges(ctx));
    }
  }
}
