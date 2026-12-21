import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateKnowledgeFaqDto, UpdateKnowledgeFaqDto } from '../dto/knowledge.dto';
import { KnowledgeFaq } from '../entities/knowledge-faq.entity';

/** After-sales FAQs. status: active = published, inactive = draft / withdrawn. */
@Injectable()
export class KnowledgeFaqService {
  constructor(
    @InjectRepository(KnowledgeFaq)
    private readonly faqRepository: Repository<KnowledgeFaq>,
  ) {}

  async findAll(filters?: {
    search?: string;
    category?: string;
    status?: string;
  }): Promise<KnowledgeFaq[]> {
    const qb = this.faqRepository.createQueryBuilder('faq').where("faq.status <> 'archived'");

    if (filters?.search) {
      qb.andWhere('(faq.question ILIKE :search OR faq.answer ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }
    if (filters?.category) {
      qb.andWhere('faq.category = :category', { category: filters.category });
    }
    if (filters?.status) {
      qb.andWhere('faq.status = :status', { status: filters.status });
    }

    qb.orderBy('faq.helpful', 'DESC');
    return qb.getMany();
  }

  async findOne(id: string): Promise<KnowledgeFaq> {
    const faq = await this.faqRepository.findOne({ where: { id } });
    if (!faq || faq.status === 'archived') {
      throw new NotFoundException('FAQ not found');
    }
    return faq;
  }

  /** Expanding an FAQ counts a view. */
  async view(id: string): Promise<KnowledgeFaq> {
    const faq = await this.findOne(id);
    await this.faqRepository.increment({ id }, 'views', 1);
    faq.views += 1;
    return faq;
  }

  async create(dto: CreateKnowledgeFaqDto, author?: string): Promise<KnowledgeFaq> {
    return this.faqRepository.save(
      this.faqRepository.create({
        question: dto.question.trim(),
        answer: dto.answer,
        category: dto.category?.trim() || 'General',
        featured: dto.featured ?? false,
        status: dto.status ?? 'active',
        author: author ?? null,
      }),
    );
  }

  async update(id: string, dto: UpdateKnowledgeFaqDto): Promise<KnowledgeFaq> {
    const faq = await this.findOne(id);
    Object.assign(faq, {
      ...(dto.question !== undefined && { question: dto.question.trim() }),
      ...(dto.answer !== undefined && { answer: dto.answer }),
      ...(dto.category !== undefined && { category: dto.category.trim() || 'General' }),
      ...(dto.featured !== undefined && { featured: dto.featured }),
    });
    return this.faqRepository.save(faq);
  }

  async setPublished(id: string, published: boolean): Promise<KnowledgeFaq> {
    const faq = await this.findOne(id);
    const status = published ? 'active' : 'inactive';
    if (faq.status === status) {
      throw new BadRequestException(
        published ? 'FAQ is already published' : 'FAQ is not published',
      );
    }
    faq.status = status;
    return this.faqRepository.save(faq);
  }

  async archive(id: string): Promise<{ id: string; archived: true }> {
    const faq = await this.findOne(id);
    faq.status = 'archived';
    await this.faqRepository.save(faq);
    return { id, archived: true };
  }
}
