import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { PendingApprovalItem } from '../entities/pending-approval-item.entity';
import { PendingApprovalItemService } from '../services/pending-approval-item.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { PendingApprovalDecisionDto } from '../dto/pending-approval-decision.dto';

// The caller's company; the header only applies to an unscoped system admin.
const company = (header?: string) => companyOr(header, 'default');
@Controller('workflow/pending-approvals')
export class PendingApprovalItemController {
  constructor(
    private readonly pendingApprovalService: PendingApprovalItemService,
  ) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(PendingApprovalItem)) data: Partial<PendingApprovalItem>,
  ): Promise<PendingApprovalItem> {
    return this.pendingApprovalService.create(company(companyId), data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ): Promise<PendingApprovalItem[]> {
    return this.pendingApprovalService.findAll(company(companyId), { status, priority });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<PendingApprovalItem> {
    return this.pendingApprovalService.findOne(company(companyId), id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PendingApprovalItem)) data: Partial<PendingApprovalItem>,
  ): Promise<PendingApprovalItem> {
    return this.pendingApprovalService.update(company(companyId), id, data);
  }

  @Post(':id/decision')
  decide(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() body: PendingApprovalDecisionDto,
  ): Promise<PendingApprovalItem> {
    return this.pendingApprovalService.decide(company(companyId), id, body.decision, body.comments);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.pendingApprovalService.delete(company(companyId), id);
  }
}
