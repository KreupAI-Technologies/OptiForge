import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { ApprovalRoutingInterceptor } from './approval-routing.interceptor';
import { ApprovalRoutingService } from './approval-routing.service';

/**
 * Connects the approvals of every module to the workflow inbox. Nothing imports
 * this module except AppModule, so it may use services of all the others.
 */
@Module({
  imports: [WorkflowModule, AuthModule],
  providers: [
    ApprovalRoutingService,
    { provide: APP_INTERCEPTOR, useClass: ApprovalRoutingInterceptor },
  ],
})
export class ApprovalRoutingModule {}
