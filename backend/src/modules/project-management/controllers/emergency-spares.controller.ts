import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { EmergencySpareService, SpareRequestInput } from '../services/emergency-spare.service';

@Controller('api/project-management/emergency-spares')
export class EmergencySparesController {
  constructor(private readonly spareService: EmergencySpareService) {}

  @Get()
  listRequests(@Query('projectId') projectId?: string) {
    return this.spareService.list(projectId);
  }

  @Post()
  requestSpare(@Body() body: SpareRequestInput) {
    return this.spareService.requestSpare(body);
  }

  /** Approves and raises a draft emergency purchase requisition. */
  @Put(':id/approve')
  approveRequest(@Param('id') requestId: string) {
    return this.spareService.approveRequest(requestId);
  }

  @Put(':id/reject')
  rejectRequest(@Param('id') requestId: string, @Body('reason') reason: string) {
    return this.spareService.rejectRequest(requestId, reason);
  }
}
