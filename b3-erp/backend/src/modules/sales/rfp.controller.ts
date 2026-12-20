import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
} from '@nestjs/common';
import { RFPService } from './rfp.service';
import { CreateRFPDto } from './dto/create-rfp.dto';
import { UpdateRFPDto } from './dto/update-rfp.dto';
import { RFPStatus } from './entities/rfp.entity';

import { LostBidDto, NoBidDto, ShortlistBidDto, SubmitBidDto, WonBidDto } from './dto/rfp-bid.dto';
import { actorOr } from '../../common/tenancy/tenant-context';
@Controller('sales/rfp')
export class RFPController {
  constructor(private readonly rfpService: RFPService) {}

  @Post()
  create(@Body() createRFPDto: CreateRFPDto) {
    return this.rfpService.create(createRFPDto);
  }

  @Get()
  findAll(
    @Query('status') status?: RFPStatus,
    @Query('bidStatus') bidStatus?: string,
    @Query('priority') priority?: string,
    @Query('type') type?: string,
    @Query('customerId') customerId?: string,
    @Query('assignedTo') assignedTo?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('search') search?: string,
  ) {
    return this.rfpService.findAll({
      status,
      bidStatus,
      priority,
      type,
      customerId,
      assignedTo,
      fromDate,
      toDate,
      search,
    });
  }

  @Get('statistics')
  getStatistics() {
    return this.rfpService.getStatistics();
  }

  @Get('dashboard')
  getDashboard() {
    return this.rfpService.getDashboard();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.rfpService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateRFPDto: UpdateRFPDto) {
    return this.rfpService.update(id, updateRFPDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.rfpService.remove(id);
    return { message: 'RFP deleted successfully' };
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body()
    body: {
      status: RFPStatus;
      updatedBy: string;
      comments?: string;
    },
  ) {
    return this.rfpService.updateStatus(
      id,
      body.status,
      actorOr(body.updatedBy),
      body.comments,
    );
  }

  @Post(':id/attachments')
  addAttachment(
    @Param('id') id: string,
    @Body() body: { attachment: any; uploadedBy: string },
  ) {
    return this.rfpService.addAttachment(id, body.attachment, actorOr(body.uploadedBy));
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Body() body: { updatedBy: string },
  ) {
    return this.rfpService.removeAttachment(id, attachmentId, actorOr(body.updatedBy));
  }

  @Post(':id/evaluations')
  addEvaluation(@Param('id') id: string, @Body() evaluation: any) {
    return this.rfpService.addEvaluation(id, evaluation);
  }

  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() body: { comments?: string },
    @Req() req: any,
  ) {
    // The approver is the logged-in user, never a body field.
    return this.rfpService.approve(id, req.user?.username ?? req.user?.id, body.comments);
  }

  @Post(':id/reject')
  reject(
    @Param('id') id: string,
    @Body() body: { comments: string },
    @Req() req: any,
  ) {
    return this.rfpService.reject(id, req.user?.username ?? req.user?.id, body.comments);
  }

  // Bid outcome ------------------------------------------------------------

  @Post(':id/bid/submit')
  submitBid(@Param('id') id: string, @Body() body: SubmitBidDto) {
    return this.rfpService.submitBid(id, body);
  }

  @Post(':id/bid/shortlisted')
  shortlist(@Param('id') id: string, @Body() body: ShortlistBidDto) {
    return this.rfpService.shortlist(id, body?.notes);
  }

  @Post(':id/bid/won')
  won(@Param('id') id: string, @Body() body: WonBidDto) {
    return this.rfpService.markWon(id, body ?? {});
  }

  @Post(':id/bid/lost')
  lost(@Param('id') id: string, @Body() body: LostBidDto) {
    return this.rfpService.markLost(id, body);
  }

  @Post(':id/bid/no-bid')
  noBid(@Param('id') id: string, @Body() body: NoBidDto) {
    return this.rfpService.noBid(id, body.reason);
  }
}
