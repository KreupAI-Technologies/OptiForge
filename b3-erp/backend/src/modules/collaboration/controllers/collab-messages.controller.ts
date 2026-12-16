import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { CollaborationService } from '../services/collaboration.service';
import { SendCollabMessageDto } from '../dto/collab-write.dto';

@Controller('collaboration/messages')
export class CollabMessagesController {
  constructor(private readonly service: CollaborationService) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('companyId') companyIdQuery?: string,
    @Query('channelId') channelId?: string,
  ) {
    return this.service.findMessages(companyId || companyIdQuery, channelId);
  }

  @Post()
  create(@Headers('x-company-id') companyId: string, @Body() dto: SendCollabMessageDto) {
    return this.service.sendMessage(companyId, dto);
  }
}
