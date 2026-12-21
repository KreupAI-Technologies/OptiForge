import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmDocumentApprovalsService } from '../services/pm-document-approvals.service';
import { PmDocumentApprovalEntity } from '../entities/pm-document-approval.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import {
  DecideDocumentApprovalDto,
  RequestDocumentApprovalDto,
} from '../dto/pm-document-approval.dto';
@Controller('project-management/document-approvals')
export class PmDocumentApprovalsController {
  constructor(private readonly service: PmDocumentApprovalsService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string, @Query('status') status?: string) {
    return this.service.findAll(companyOr(companyId, 'default'), status);
  }

  /** Send a document for approval (records the requester). */
  @Post('request')
  request(@Body() dto: RequestDocumentApprovalDto) {
    return this.service.request(dto);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: DecideDocumentApprovalDto) {
    return this.service.approve(id, dto);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: DecideDocumentApprovalDto) {
    return this.service.reject(id, dto);
  }

  @Post(':id/remind')
  remind(@Param('id') id: string) {
    return this.service.remind(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(
      new EntityBodyPipe(PmDocumentApprovalEntity, {
        deny: ['status', 'approvedBy', 'approvalDate', 'requestedBy', 'decidedBy', 'decidedAt'],
      }),
    )
    body: Partial<PmDocumentApprovalEntity>,
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(
      new EntityBodyPipe(PmDocumentApprovalEntity, {
        deny: ['status', 'approvedBy', 'approvalDate', 'requestedBy', 'decidedBy', 'decidedAt'],
      }),
    )
    body: Partial<PmDocumentApprovalEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
