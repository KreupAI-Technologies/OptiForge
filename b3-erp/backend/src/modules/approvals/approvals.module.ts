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

/**
 * Tables of the retired first approval engine. Its API (/api/approvals) took
 * the approver from the request body and was replaced by the workflow
 * module's approvals (/workflow/approvals), which the app uses. The entities
 * stay registered so existing rows and the schema check are untouched.
 */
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
    ],
})
export class ApprovalsModule {}
