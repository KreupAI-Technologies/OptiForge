import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { KnowledgeBaseService } from '../services/knowledge-base.service';
import { KnowledgeFeedbackDto } from '../dto/knowledge-feedback.dto';
import { PrismaBodyPipe } from '../../../common/validation/prisma-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';

/** Counters and lifecycle fields the server owns. */
const ARTICLE_DENY = [
  'articleNumber',
  'status',
  'publishedDate',
  'viewCount',
  'helpfulCount',
  'notHelpfulCount',
  'isActive',
  'relatedTickets',
];

const scope = (requested?: string | null) => companyOr(requested, '');

/**
 * Knowledge base articles and categories (/support/knowledge). Articles live
 * in crm_knowledge_articles, shared with the CRM knowledge base.
 */
@ApiTags('Support Knowledge Base')
@Controller('support/knowledge')
export class SupportKnowledgeArticleController {
  constructor(private readonly kb: KnowledgeBaseService) {}

  // ─── Categories ─────────────────────────────────────────────────────────

  @Get('categories')
  getCategories(@Query('companyId') companyId?: string) {
    return this.kb.getCategories(scope(companyId), { includeChildren: true });
  }

  @Get('categories/:id')
  getCategory(@Param('id') id: string) {
    return this.kb.getCategoryById(id);
  }

  @Post('categories')
  createCategory(
    @Body(
      new PrismaBodyPipe('KnowledgeCategory', { deny: ['articleCount', 'viewCount', 'isActive'] }),
    )
    body: Record<string, any>,
  ) {
    if (!body.name || !body.code) throw new BadRequestException('code and name are required');
    return this.kb.createCategory({ ...body, companyId: scope(body.companyId) } as any);
  }

  @Put('categories/:id')
  updateCategory(
    @Param('id') id: string,
    @Body(
      new PrismaBodyPipe('KnowledgeCategory', {
        deny: ['articleCount', 'viewCount', 'isActive', 'companyId'],
      }),
    )
    body: Record<string, any>,
  ) {
    return this.kb.updateCategory(id, body);
  }

  @Delete('categories/:id')
  async deleteCategory(@Param('id') id: string) {
    await this.kb.deleteCategory(id);
    return { success: true };
  }

  // ─── Articles ───────────────────────────────────────────────────────────

  @Get('articles')
  getArticles(
    @Query('companyId') companyId?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.kb.getArticles(scope(companyId), {
      category: category || undefined,
      status: status || undefined,
      search: search || undefined,
      page: Math.max(1, page),
      limit: Math.min(Math.max(1, limit), 500),
    });
  }

  @Get('articles/search')
  search(
    @Query('query') query = '',
    @Query('companyId') companyId?: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit = 10,
  ) {
    if (!query.trim()) return [];
    return this.kb.searchArticles(
      scope(companyId),
      query.trim(),
      Math.min(Math.max(1, limit), 100),
    );
  }

  @Get('articles/popular')
  popular(
    @Query('companyId') companyId?: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit = 10,
  ) {
    return this.kb.getPopularArticles(scope(companyId), Math.min(Math.max(1, limit), 100));
  }

  @Get('articles/:id')
  getArticle(@Param('id') id: string) {
    return this.kb.getArticleById(id);
  }

  @Post('articles')
  createArticle(
    @Body(new PrismaBodyPipe('CrmKnowledgeArticle', { deny: ARTICLE_DENY }))
    body: Record<string, any>,
  ) {
    if (!body.title?.trim()) throw new BadRequestException('title is required');
    return this.kb.createArticle({
      ...body,
      title: body.title.trim(),
      content: body.content ?? '',
      category: body.category || 'general',
      companyId: scope(body.companyId),
    } as any);
  }

  @Put('articles/:id')
  updateArticle(
    @Param('id') id: string,
    @Body(new PrismaBodyPipe('CrmKnowledgeArticle', { deny: [...ARTICLE_DENY, 'companyId'] }))
    body: Record<string, any>,
  ) {
    return this.kb.updateArticle(id, body);
  }

  @Patch('articles/:id')
  patchArticle(
    @Param('id') id: string,
    @Body(new PrismaBodyPipe('CrmKnowledgeArticle', { deny: [...ARTICLE_DENY, 'companyId'] }))
    body: Record<string, any>,
  ) {
    return this.kb.updateArticle(id, body);
  }

  @Post('articles/:id/publish')
  publish(@Param('id') id: string) {
    return this.kb.publishArticle(id);
  }

  @Post('articles/:id/archive')
  archive(@Param('id') id: string) {
    return this.kb.archiveArticle(id);
  }

  @Post('articles/:id/view')
  view(@Param('id') id: string) {
    return this.kb.incrementViewCount(id);
  }

  @Post('articles/:id/rate')
  rate(@Param('id') id: string, @Body() body: KnowledgeFeedbackDto) {
    return this.kb.rateArticle(id, body.helpful);
  }

  @Delete('articles/:id')
  async remove(@Param('id') id: string) {
    await this.kb.deleteArticle(id);
    return { success: true };
  }
}
