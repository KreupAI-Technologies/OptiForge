import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
    ApprovalChain,
    ApprovalLevel,
    ApprovalRequest,
    ApprovalHistory,
    ApprovalComment,
    ApprovalAttachment,
    UserTask,
} from './entities';
import { ApprovalChainService } from './services/approval-chain.service';
import { ApprovalWorkflowService } from './services/approval-workflow.service';
import { ApprovalChainSeederService } from './services/approval-chain-seeder.service';
import { ApprovalsController } from './approvals.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            ApprovalChain,
            ApprovalLevel,
            ApprovalRequest,
            ApprovalHistory,
            ApprovalComment,
            ApprovalAttachment,
            UserTask,
        ]),
        NotificationsModule, // For approval/rejection notification delivery
    ],
    controllers: [ApprovalsController],
    providers: [ApprovalChainService, ApprovalWorkflowService, ApprovalChainSeederService],
    exports: [ApprovalChainService, ApprovalWorkflowService, ApprovalChainSeederService],
})
export class ApprovalsModule {}
