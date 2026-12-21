import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JoinerService } from './joiner.service';
import {
  AddDocumentDto,
  AddItemDto,
  CancelDto,
  JoinDto,
  StartOnboardingDto,
  UpdateDocumentDto,
  UpdateItemDto,
} from './joiner.dto';

/** New-joiner onboarding: staged checklist, joining documents, joining day. */
@ApiTags('HR - Onboarding')
@Controller('hr/onboarding')
export class JoinerController {
  constructor(private readonly service: JoinerService) {}

  @Get('summary')
  summary() {
    return this.service.summary();
  }

  @Get()
  list(
    @Query('status') status?: string,
    @Query('stage') stage?: string,
    @Query('search') search?: string,
  ) {
    return this.service.list({ status, stage, search });
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }

  @Post()
  start(@Body() dto: StartOnboardingDto) {
    return this.service.start(dto);
  }

  @Put(':id/items/:itemId')
  updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.service.updateItem(id, itemId, dto);
  }

  @Post(':id/items')
  addItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddItemDto) {
    return this.service.addItem(id, dto);
  }

  @Post(':id/documents')
  addDocument(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddDocumentDto) {
    return this.service.addDocument(id, dto);
  }

  @Put(':id/documents/:docId')
  updateDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.service.updateDocument(id, docId, dto);
  }

  @Post(':id/join')
  join(@Param('id', ParseUUIDPipe) id: string, @Body() dto: JoinDto) {
    return this.service.join(id, dto);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDto) {
    return this.service.cancel(id, dto.reason);
  }
}
