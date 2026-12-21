import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeBase, KnowledgeCategory } from '../entities/knowledge-base.entity';
import { CreateKnowledgeArticleDto, UpdateKnowledgeArticleDto } from '../dto/knowledge.dto';

/** After-sales knowledge-base articles: author, publish, withdraw, archive. */
@Injectable()
export class KnowledgeArticleService {
  constructor(
    @InjectRepository(KnowledgeBase)
    private readonly repo: Repository<KnowledgeBase>,
  ) {}

  /** Live (not archived) articles; status filters draft / published. */
  async findAll(filters?: {
    category?: KnowledgeCategory;
    search?: string;
    status?: string;
  }): Promise<KnowledgeBase[]> {
    const qb = this.repo.createQueryBuilder('kb').where('kb.isActive = true');
    if (filters?.category) {
      qb.andWhere('kb.category = :category', { category: filters.category });
    }
    if (filters?.status) {
      qb.andWhere('kb.status = :status', { status: filters.status });
    }
    if (filters?.search) {
      qb.andWhere(
        '(kb.title ILIKE :search OR kb.content ILIKE :search OR kb.summary ILIKE :search)',
        {
          search: `%${filters.search}%`,
        },
      );
    }
    return qb.orderBy('kb.updatedAt', 'DESC').getMany();
  }

  async get(id: string): Promise<KnowledgeBase> {
    const kb = await this.repo.findOne({ where: { id, isActive: true } });
    if (!kb) {
      throw new NotFoundException('Knowledge base article not found');
    }
    return kb;
  }

  /** Opening an article counts a view. */
  async read(id: string): Promise<KnowledgeBase> {
    const kb = await this.get(id);
    await this.repo.increment({ id }, 'viewCount', 1);
    kb.viewCount += 1;
    return kb;
  }

  async create(dto: CreateKnowledgeArticleDto, author?: string): Promise<KnowledgeBase> {
    const status = dto.status ?? 'draft';
    const kb = this.repo.create({
      title: dto.title.trim(),
      content: dto.content,
      summary: dto.summary ?? null,
      category: dto.category ?? KnowledgeCategory.REPAIR_GUIDE,
      tags: dto.tags ?? [],
      productModel: dto.productModel ?? null,
      featured: dto.featured ?? false,
      author: author ?? null,
      status,
      publishedAt: status === 'published' ? new Date() : null,
      isActive: true,
    } as Partial<KnowledgeBase>);
    return this.repo.save(kb);
  }

  async update(id: string, dto: UpdateKnowledgeArticleDto): Promise<KnowledgeBase> {
    const kb = await this.get(id);
    Object.assign(kb, {
      ...(dto.title !== undefined && { title: dto.title.trim() }),
      ...(dto.content !== undefined && { content: dto.content }),
      ...(dto.summary !== undefined && { summary: dto.summary }),
      ...(dto.category !== undefined && { category: dto.category }),
      ...(dto.tags !== undefined && { tags: dto.tags }),
      ...(dto.productModel !== undefined && { productModel: dto.productModel }),
      ...(dto.featured !== undefined && { featured: dto.featured }),
    });
    return this.repo.save(kb);
  }

  async publish(id: string): Promise<KnowledgeBase> {
    const kb = await this.get(id);
    if (kb.status === 'published') {
      throw new BadRequestException('Article is already published');
    }
    kb.status = 'published';
    kb.publishedAt = new Date();
    return this.repo.save(kb);
  }

  async unpublish(id: string): Promise<KnowledgeBase> {
    const kb = await this.get(id);
    if (kb.status !== 'published') {
      throw new BadRequestException('Only a published article can be withdrawn');
    }
    kb.status = 'draft';
    return this.repo.save(kb);
  }

  /** Archives the article (kept for history, hidden everywhere). */
  async archive(id: string): Promise<{ id: string; archived: true }> {
    const kb = await this.get(id);
    kb.isActive = false;
    await this.repo.save(kb);
    return { id, archived: true };
  }
}
