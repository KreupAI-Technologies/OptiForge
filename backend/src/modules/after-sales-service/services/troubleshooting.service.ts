import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TroubleshootingGuideDto } from '../dto/knowledge.dto';
import { TroubleshootingGuide } from '../entities/troubleshooting-guide.entity';

/**
 * Troubleshooting guides (as_troubleshooting_guides) for the after-sales
 * knowledge base. Helpful votes go through KnowledgeVoteService (itemType
 * guide); successRate is the share of helpful votes.
 */
@Injectable()
export class TroubleshootingService {
  constructor(
    @InjectRepository(TroubleshootingGuide)
    private readonly repo: Repository<TroubleshootingGuide>,
  ) {}

  getGuides(filters?: {
    status?: string;
    category?: string;
    search?: string;
  }): Promise<TroubleshootingGuide[]> {
    const qb = this.repo.createQueryBuilder('g').where("g.status <> 'archived'");
    if (filters?.status) qb.andWhere('g.status = :status', { status: filters.status });
    if (filters?.category) qb.andWhere('g.category = :category', { category: filters.category });
    if (filters?.search) {
      qb.andWhere('(g.title ILIKE :s OR g.symptom ILIKE :s OR CAST(g.symptoms AS text) ILIKE :s)', {
        s: `%${filters.search}%`,
      });
    }
    return qb.orderBy('g.helpful', 'DESC').addOrderBy('g.updatedAt', 'DESC').getMany();
  }

  async get(id: string): Promise<TroubleshootingGuide> {
    const guide = await this.repo.findOne({ where: { id } });
    if (!guide || guide.status === 'archived') {
      throw new NotFoundException('Troubleshooting guide not found');
    }
    return guide;
  }

  create(dto: TroubleshootingGuideDto): Promise<TroubleshootingGuide> {
    return this.repo.save(this.repo.create(this.fields(dto)));
  }

  async update(id: string, dto: TroubleshootingGuideDto): Promise<TroubleshootingGuide> {
    const guide = await this.get(id);
    Object.assign(guide, this.fields(dto));
    return this.repo.save(guide);
  }

  async archive(id: string): Promise<{ id: string; archived: true }> {
    const guide = await this.get(id);
    guide.status = 'archived';
    await this.repo.save(guide);
    return { id, archived: true };
  }

  async view(id: string): Promise<TroubleshootingGuide> {
    const guide = await this.get(id);
    await this.repo.increment({ id }, 'views', 1);
    guide.views += 1;
    return guide;
  }

  /** After a vote: successRate = helpful share of all votes, in percent. */
  async refreshSuccessRate(id: string): Promise<TroubleshootingGuide> {
    const guide = await this.get(id);
    const total = (guide.helpful ?? 0) + (guide.unhelpful ?? 0);
    guide.successRate = total ? Math.round(((guide.helpful ?? 0) / total) * 10000) / 100 : 0;
    return this.repo.save(guide);
  }

  private fields(dto: TroubleshootingGuideDto): Partial<TroubleshootingGuide> {
    const clean = (list?: string[]) => (list ?? []).map((s) => s.trim()).filter(Boolean);
    const symptoms = clean(dto.symptoms);
    return {
      title: dto.title.trim(),
      category: dto.category?.trim() || 'General',
      difficulty: dto.difficulty ?? 'medium',
      timeEstimateMinutes: dto.timeEstimateMinutes ?? null,
      estimatedTime: dto.timeEstimateMinutes != null ? `${dto.timeEstimateMinutes} min` : null,
      symptoms,
      symptom: symptoms[0] ?? null,
      causes: clean(dto.causes),
      steps: clean(dto.steps),
      relatedProducts: clean(dto.relatedProducts),
      requiresService: dto.requiresService ?? false,
      status: dto.status ?? 'published',
    } as Partial<TroubleshootingGuide>;
  }
}
