import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attachment } from '../../attachments/entities/attachment.entity';
import { CreateKnowledgeManualDto, UpdateKnowledgeManualDto } from '../dto/knowledge.dto';
import { KnowledgeManual } from '../entities/knowledge-manual.entity';

/** Attachment entityType that owns a manual's uploaded file. */
export const MANUAL_ATTACHMENT_TYPE = 'after-sales-manual';

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatOf(fileName: string, mimeType: string): string {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf' || mimeType === 'application/pdf') return 'pdf';
  if (ext === 'epub') return 'epub';
  return 'doc';
}

@Injectable()
export class KnowledgeManualService {
  constructor(
    @InjectRepository(KnowledgeManual)
    private readonly manualRepository: Repository<KnowledgeManual>,
    @InjectRepository(Attachment)
    private readonly attachments: Repository<Attachment>,
  ) {}

  async findAll(filters?: {
    search?: string;
    category?: string;
    format?: string;
  }): Promise<KnowledgeManual[]> {
    const qb = this.manualRepository.createQueryBuilder('manual');

    if (filters?.search) {
      qb.andWhere(
        '(manual.title ILIKE :search OR manual.productModel ILIKE :search OR manual.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }
    if (filters?.category) {
      qb.andWhere('manual.category = :category', { category: filters.category });
    }
    if (filters?.format) {
      qb.andWhere('manual.format = :format', { format: filters.format });
    }

    qb.orderBy('manual.datePublished', 'DESC', 'NULLS LAST').addOrderBy('manual.createdAt', 'DESC');
    return qb.getMany();
  }

  async findOne(id: string): Promise<KnowledgeManual> {
    const manual = await this.manualRepository.findOne({ where: { id } });
    if (!manual) {
      throw new NotFoundException('Manual not found');
    }
    return manual;
  }

  async create(dto: CreateKnowledgeManualDto, author?: string): Promise<KnowledgeManual> {
    const manual = this.manualRepository.create({
      title: dto.title.trim(),
      productModel: dto.productModel ?? null,
      description: dto.description ?? null,
      category: dto.category?.trim() || 'General',
      language: dto.language?.trim() || 'English',
      pages: dto.pages ?? 0,
      featured: dto.featured ?? false,
      datePublished: dto.datePublished ?? new Date().toISOString().slice(0, 10),
      author: author ?? null,
    } as Partial<KnowledgeManual>);
    const saved = await this.manualRepository.save(manual);
    if (dto.attachmentId) {
      await this.attachFile(saved, dto.attachmentId);
      return this.manualRepository.save(saved);
    }
    return saved;
  }

  async update(id: string, dto: UpdateKnowledgeManualDto): Promise<KnowledgeManual> {
    const manual = await this.findOne(id);
    Object.assign(manual, {
      ...(dto.title !== undefined && { title: dto.title.trim() }),
      ...(dto.productModel !== undefined && { productModel: dto.productModel }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.category !== undefined && { category: dto.category.trim() || 'General' }),
      ...(dto.language !== undefined && { language: dto.language.trim() || 'English' }),
      ...(dto.pages !== undefined && { pages: dto.pages }),
      ...(dto.featured !== undefined && { featured: dto.featured }),
    });
    if (dto.attachmentId && dto.attachmentId !== manual.attachmentId) {
      await this.attachFile(manual, dto.attachmentId);
      manual.versions = (manual.versions ?? 1) + (manual.attachmentId ? 1 : 0);
    }
    return this.manualRepository.save(manual);
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const manual = await this.findOne(id);
    await this.manualRepository.remove(manual);
    return { id, deleted: true };
  }

  /**
   * Counts a download and returns the stored file to fetch
   * (GET /attachments/:attachmentId/download).
   */
  async download(
    id: string,
  ): Promise<{ attachmentId: string; fileName: string | null; downloads: number }> {
    const manual = await this.findOne(id);
    if (!manual.attachmentId) {
      throw new BadRequestException('No file has been uploaded for this manual');
    }
    await this.manualRepository.increment({ id }, 'downloads', 1);
    return {
      attachmentId: manual.attachmentId,
      fileName: manual.fileName,
      downloads: (manual.downloads ?? 0) + 1,
    };
  }

  /** Points the manual at an uploaded attachment and records its name, size and format. */
  private async attachFile(manual: KnowledgeManual, attachmentId: string): Promise<void> {
    const file = await this.attachments.findOne({ where: { id: attachmentId } });
    if (!file) {
      throw new BadRequestException('Uploaded file not found');
    }
    if (file.entityType !== MANUAL_ATTACHMENT_TYPE) {
      throw new BadRequestException(`The file must be uploaded as ${MANUAL_ATTACHMENT_TYPE}`);
    }
    if (file.entityId !== manual.id) {
      file.entityId = manual.id;
      await this.attachments.save(file);
    }
    manual.attachmentId = file.id;
    manual.fileName = file.fileName;
    manual.fileSize = humanSize(Number(file.size) || 0);
    manual.format = formatOf(file.fileName, file.mimeType);
  }
}
