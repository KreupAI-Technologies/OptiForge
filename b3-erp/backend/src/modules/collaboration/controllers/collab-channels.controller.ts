import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { CollaborationService } from '../services/collaboration.service';
import { CreateCollabChannelDto } from '../dto/collab-write.dto';

@Controller('collaboration/channels')
export class CollabChannelsController {
  constructor(private readonly service: CollaborationService) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('companyId') companyIdQuery?: string,
  ) {
    return this.service.findChannels(companyId || companyIdQuery);
  }

  @Post()
  create(@Headers('x-company-id') companyId: string, @Body() dto: CreateCollabChannelDto) {
    return this.service.createChannel(companyId, dto);
  }
}
