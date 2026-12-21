import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { CreateKnowledgeManualDto, UpdateKnowledgeManualDto } from '../dto/knowledge.dto';
import { KnowledgeManualService } from './knowledge-manual.service';

@ApiTags('After Sales - Knowledge Manuals')
@Controller('after-sales-service/knowledge-manuals')
export class KnowledgeManualController {
  constructor(private readonly svc: KnowledgeManualService) {}

  @Get()
  @ApiOperation({ summary: 'List product manuals' })
  findAll(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('format') format?: string,
  ) {
    return this.svc.findAll({ search, category, format });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product manual by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.findOne(id);
  }

  /** Upload the file first (POST /attachments, entityType after-sales-manual), then pass its id. */
  @Post()
  create(@Body() body: CreateKnowledgeManualDto, @Req() req: any) {
    return this.svc.create(body, req.user?.username);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateKnowledgeManualDto) {
    return this.svc.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.remove(id);
  }

  /** Counts a download; returns the attachment to fetch. */
  @Post(':id/download')
  @Permissions('SERVICE_VIEW')
  download(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.download(id);
  }
}
