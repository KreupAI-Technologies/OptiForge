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
import {
  CreateKnowledgeFaqDto,
  KnowledgeVoteDto,
  UpdateKnowledgeFaqDto,
} from '../dto/knowledge.dto';
import { KnowledgeFaqService } from './knowledge-faq.service';
import { KnowledgeVoteService } from './knowledge-vote.service';

@ApiTags('After Sales - Knowledge FAQs')
@Controller('after-sales-service/knowledge-faqs')
export class KnowledgeFaqController {
  constructor(
    private readonly svc: KnowledgeFaqService,
    private readonly votes: KnowledgeVoteService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List knowledge base FAQs' })
  findAll(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
  ) {
    return this.svc.findAll({ search, category, status });
  }

  /** itemId -> helpful for the signed-in user's votes on FAQs. */
  @Get('my-votes')
  myVotes(@Req() req: any) {
    return this.votes.myVotes('faq', req.user?.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a knowledge base FAQ by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.findOne(id);
  }

  @Post()
  create(@Body() body: CreateKnowledgeFaqDto, @Req() req: any) {
    return this.svc.create(body, req.user?.username);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateKnowledgeFaqDto) {
    return this.svc.update(id, body);
  }

  @Post(':id/publish')
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.setPublished(id, true);
  }

  @Post(':id/unpublish')
  unpublish(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.setPublished(id, false);
  }

  @Delete(':id')
  archive(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.archive(id);
  }

  /** Counts a view when a reader opens the answer. */
  @Post(':id/view')
  @Permissions('SERVICE_VIEW')
  view(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.view(id);
  }

  @Post(':id/vote')
  @Permissions('SERVICE_VIEW')
  vote(@Param('id', ParseUUIDPipe) id: string, @Body() body: KnowledgeVoteDto, @Req() req: any) {
    return this.votes.vote('faq', id, req.user, body.helpful);
  }
}
