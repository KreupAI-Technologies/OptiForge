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
import { ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import {
  CreateKnowledgeArticleDto,
  KnowledgeVoteDto,
  UpdateKnowledgeArticleDto,
} from '../dto/knowledge.dto';
import { KnowledgeCategory } from '../entities/knowledge-base.entity';
import { KnowledgeArticleService } from './knowledge-article.service';
import { KnowledgeVoteService } from './knowledge-vote.service';

@ApiTags('After Sales - Knowledge Articles')
@Controller('after-sales/knowledge')
export class KnowledgeArticleController {
  constructor(
    private readonly articles: KnowledgeArticleService,
    private readonly votes: KnowledgeVoteService,
  ) {}

  @Get()
  list(
    @Query('category') category?: KnowledgeCategory,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.articles.findAll({ category, search, status });
  }

  /** itemId -> helpful for the signed-in user's votes on articles. */
  @Get('my-votes')
  myVotes(@Req() req: any) {
    return this.votes.myVotes('article', req.user?.id);
  }

  @Get(':id')
  read(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.read(id);
  }

  @Post()
  create(@Body() body: CreateKnowledgeArticleDto, @Req() req: any) {
    return this.articles.create(body, req.user?.username);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateKnowledgeArticleDto) {
    return this.articles.update(id, body);
  }

  @Post(':id/publish')
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.publish(id);
  }

  @Post(':id/unpublish')
  unpublish(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.unpublish(id);
  }

  @Delete(':id')
  archive(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.archive(id);
  }

  /** Any reader may vote; one vote per user, changeable. */
  @Post(':id/vote')
  @Permissions('SERVICE_VIEW')
  vote(@Param('id', ParseUUIDPipe) id: string, @Body() body: KnowledgeVoteDto, @Req() req: any) {
    return this.votes.vote('article', id, req.user, body.helpful);
  }
}
