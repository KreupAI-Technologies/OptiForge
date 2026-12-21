import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { ExitService } from './exit.service';
import {
  AcceptResignationDto,
  AssetReturnDto,
  AssetReturnStatusDto,
  ClearanceItemDto,
  ClearanceItemStatusDto,
  CloseExitInterviewDto,
  CommentsDto,
  DeliverDocumentDto,
  EarlyReleaseDecisionDto,
  EarlyReleaseDto,
  ExitInterviewResponseDto,
  GenerateDocumentDto,
  OptionalReasonDto,
  PaySettlementDto,
  ScheduleExitInterviewDto,
  SettlementDto,
  SignOffDto,
  SubmitResignationDto,
} from './exit.dto';

/** Employee exits: resignation, clearance, exit interview, full & final, documents. */
@ApiTags('HR - Exits')
@Controller('hr/exits')
export class ExitController {
  constructor(private readonly service: ExitService) {}

  @Get('summary')
  summary() {
    return this.service.summary();
  }

  /** status: comma separated resignation statuses; stage: clearance, settlement, ready_to_exit, ... */
  @Get()
  list(
    @Query('status') status?: string,
    @Query('stage') stage?: string,
    @Query('search') search?: string,
  ) {
    return this.service.list({ status, stage, search });
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }

  @Post()
  submit(@Body() dto: SubmitResignationDto) {
    return this.service.submit(dto);
  }

  @Post(':id/approve')
  accept(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AcceptResignationDto) {
    return this.service.accept(id, dto);
  }

  @Post(':id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CommentsDto) {
    return this.service.reject(id, dto.comments);
  }

  @Post(':id/withdraw')
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Body() dto: OptionalReasonDto) {
    return this.service.withdraw(id, dto.reason);
  }

  @Post(':id/early-release')
  requestEarlyRelease(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EarlyReleaseDto) {
    return this.service.requestEarlyRelease(id, dto);
  }

  @Post(':id/early-release/approval')
  decideEarlyRelease(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EarlyReleaseDecisionDto) {
    return this.service.decideEarlyRelease(id, dto.approve);
  }

  @Post(':id/clearance/items')
  addClearanceItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ClearanceItemDto) {
    return this.service.addClearanceItem(id, dto);
  }

  @Put(':id/clearance/items/:itemId')
  updateClearanceItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: ClearanceItemStatusDto,
  ) {
    return this.service.updateClearanceItem(id, itemId, dto);
  }

  @Post(':id/clearance/assets')
  addAssetReturn(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssetReturnDto) {
    return this.service.addAssetReturn(id, dto);
  }

  @Put(':id/clearance/assets/:assetId')
  recordAssetReturn(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: AssetReturnStatusDto,
  ) {
    return this.service.recordAssetReturn(id, assetId, dto);
  }

  @Post(':id/clearance/sign-off')
  signOff(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SignOffDto) {
    return this.service.signOff(id, dto.department, dto.remarks);
  }

  @Post(':id/interview')
  scheduleInterview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleExitInterviewDto) {
    return this.service.scheduleInterview(id, dto);
  }

  @Put(':id/interview')
  recordInterview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ExitInterviewResponseDto) {
    return this.service.recordInterview(id, dto);
  }

  @Post(':id/interview/close')
  closeInterview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseExitInterviewDto) {
    return this.service.closeInterview(id, dto.status);
  }

  @Post(':id/settlement/calculate')
  calculate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SettlementDto) {
    return this.service.calculateSettlement(id, dto);
  }

  @Post(':id/settlement/approve')
  approveSettlement(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.approveSettlement(id);
  }

  @Post(':id/settlement/pay')
  @Permissions('HR_CONFIDENTIAL_APPROVE')
  paySettlement(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PaySettlementDto) {
    return this.service.paySettlement(id, dto);
  }

  @Post(':id/documents')
  generateDocument(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GenerateDocumentDto) {
    return this.service.generateDocument(id, dto.documentType);
  }

  @Get(':id/documents/:docId')
  documentData(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.service.documentData(id, docId);
  }

  @Post(':id/documents/:docId/deliver')
  deliverDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: DeliverDocumentDto,
  ) {
    return this.service.deliverDocument(id, docId, dto);
  }

  @Post(':id/complete')
  @Permissions('HR_CONFIDENTIAL_APPROVE')
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.complete(id);
  }
}
