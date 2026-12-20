
import {
    Controller,
    Post,
    Get,
    Param,
    Body,
    Query,
    UseInterceptors,
    UploadedFile,
    Req,
    BadRequestException,
    NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { User } from '../../it-admin/entities/user.entity';
import { USER_ID, callerIds } from '../services/approval-access';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApprovalService } from '../services/approval.service';
import { documentFileFilter, uploadLimits } from '../../../common/utils/file-upload.util';
import { TenantContext } from '../../../common/tenancy/tenant-context';

/** The signed-in user (id and username), when the request has one. */
const me = (): string[] => {
    const ctx = TenantContext.current();
    return [ctx?.userId, ctx?.username].filter((v): v is string => !!v);
};

@Controller('workflow/approvals')
export class ApprovalController {
    constructor(
        private readonly approvalService: ApprovalService,
        @InjectDataSource() private readonly dataSource: DataSource,
    ) { }

    @Post()
    async createApproval(
        @Body('projectId') projectId: string,
        @Body('approvalType') approvalType: string,
        @Body('referenceId') referenceId: string,
        @Body('workflowType') workflowType: 'sequential' | 'parallel' | 'conditional',
        @Body('steps') steps: { approverId: string; approverRole?: string; stepNumber: number }[],
        @Req() req: any,
        @Body('description') description?: string,
    ) {
        // The requester is whoever is signed in, never a request field;
        // approvers are other users of this company.
        const createdBy = req.user?.id;
        if (!createdBy) throw new BadRequestException('Not authenticated');
        if (!Array.isArray(steps) || steps.length === 0 || steps.length > 20) {
            throw new BadRequestException('steps must list 1 to 20 approvers');
        }
        const cleaned = steps.map((s) => ({
            approverId: String(s?.approverId ?? '').trim(),
            approverRole: s?.approverRole,
            stepNumber: Number(s?.stepNumber),
        }));
        if (cleaned.some((s) => !USER_ID.test(s.approverId) || !Number.isInteger(s.stepNumber) || s.stepNumber < 1)) {
            throw new BadRequestException('Each step needs a user id approverId and a stepNumber of 1 or more');
        }
        if (cleaned.some((s) => callerIds(req.user).includes(s.approverId))) {
            throw new BadRequestException('You cannot approve your own request');
        }
        const ids = [...new Set(cleaned.map((s) => s.approverId))];
        const found = await this.dataSource.getRepository(User).count({ where: { id: In(ids) } });
        if (found !== ids.length) throw new NotFoundException('One or more approvers were not found');
        return this.approvalService.createApproval(
            projectId,
            approvalType,
            referenceId,
            workflowType,
            cleaned,
            createdBy,
            description,
        );
    }

    /** ?scope=mine (raised by me), to_me (waiting on me) or all; ?status=, ?approvalType=. */
    @Get()
    async listApprovals(
        @Query('scope') scope?: 'mine' | 'to_me' | 'all',
        @Query('status') status?: string,
        @Query('approvalType') approvalType?: string,
        @Req() req?: any,
    ) {
        return this.approvalService.listApprovals(me(), { scope, status, approvalType }, req?.user ?? {});
    }

    @Get('history')
    async getApprovalHistory(
        @Query('referenceId') referenceId: string,
        @Query('approvalType') approvalType: string,
        @Req() req: any,
    ) {
        return this.approvalService.getApprovalHistory(referenceId, approvalType, req.user ?? {});
    }

    @Post(':id/action')
    async processAction(
        @Param('id') id: string,
        @Body('userId') userId: string,
        @Body('action') action: 'approve' | 'reject',
        @Body('comments') comments?: string,
    ) {
        // A signed-in user acts as themselves, whatever the body says.
        return this.approvalService.processAction(id, TenantContext.current()?.userId ?? userId, action, comments);
    }

    @Post(':id/delegate')
    async delegate(
        @Param('id') id: string,
        @Body('fromUserId') fromUserId: string,
        @Body('toUserId') toUserId: string,
        @Req() req: any,
        @Body('reason') reason?: string,
    ) {
        // fromUserId only picks the step when an administrator reassigns.
        return this.approvalService.delegate(id, req.user ?? {}, toUserId, reason, fromUserId);
    }

    @Get(':id/attachments')
    async getAttachments(@Param('id') id: string, @Req() req: any) {
        return this.approvalService.getAttachments(id, req.user ?? {});
    }

    @Post(':id/attachments')
    @UseInterceptors(FileInterceptor('file', { fileFilter: documentFileFilter, limits: uploadLimits() }))
    async addAttachment(
        @Param('id') id: string,
        @UploadedFile() file: any,
        @Req() req: any,
        @Body('documentType') documentType?: string,
    ) {
        // The uploader is whoever is signed in, not a body field.
        const userId = TenantContext.current()?.userId;
        return this.approvalService.addAttachment(id, file, userId, documentType, req.user ?? {});
    }

    @Get(':id/comments')
    async getComments(@Param('id') id: string, @Req() req: any) {
        return this.approvalService.getComments(id, req.user ?? {});
    }

    @Post(':id/comments')
    async addComment(
        @Param('id') id: string,
        @Body('body') body: string,
        @Req() req: any,
    ) {
        // Comments are signed by the session, not by body.authorId/authorName.
        const user = req.user ?? {};
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username;
        return this.approvalService.addComment(id, body, user.id, name, user);
    }

    @Get(':id')
    async getApproval(@Param('id') id: string, @Req() req: any) {
        return this.approvalService.getApprovalFor(id, req.user ?? {});
    }
}
