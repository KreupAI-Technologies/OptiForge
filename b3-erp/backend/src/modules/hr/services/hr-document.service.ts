import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { HrDocument } from '../entities/hr-document.entity';
import {
  AttachmentsService,
  UploadedFileLike,
} from '../../attachments/services/attachments.service';
import { actorOr } from '../../../common/tenancy/tenant-context';

/** Attachment entityType of the file behind an hr_documents row. */
export const HR_DOCUMENT_ATTACHMENT_TYPE = 'hr-document';

/**
 * The file columns of a document are written only by the server when a file
 * is stored, so a JSON body can't point a document at a link of its own.
 */
export function withoutFileFields<T extends Partial<HrDocument>>(data: T): T {
  const { fileUrl: _u, fileName: _n, fileSize: _s, ...rest } = data ?? ({} as T);
  return rest as T;
}

export function formatFileSize(bytes: number | undefined): string {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

@Injectable()
export class HrDocumentService {
  constructor(
    @InjectRepository(HrDocument)
    private readonly repo: Repository<HrDocument>,
    private readonly attachments: AttachmentsService,
  ) {}

  async findAll(
    companyId: string,
    docCategory?: string,
  ): Promise<HrDocument[]> {
    const where: FindOptionsWhere<HrDocument> = { companyId };
    if (docCategory) where.docCategory = docCategory;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async summary(companyId: string, docCategory?: string) {
    const rows = await this.findAll(companyId, docCategory);
    const byStatus: Record<string, number> = {};
    for (const r of rows) {
      const key = r.status || 'unknown';
      byStatus[key] = (byStatus[key] || 0) + 1;
    }
    return { total: rows.length, byStatus };
  }

  async findOne(id: string): Promise<HrDocument> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Document ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<HrDocument> & { companyId: string },
  ): Promise<HrDocument> {
    return this.repo.save(this.repo.create(withoutFileFields(data)));
  }

  /**
   * Creates the document and keeps its file in file storage, linked to the
   * new row. The row is removed again if the file can't be stored.
   */
  async createWithFile(
    file: UploadedFileLike | undefined,
    data: Partial<HrDocument> & { companyId: string },
  ): Promise<HrDocument> {
    const by = actorOr(data.uploadedBy);
    const doc = await this.repo.save(
      this.repo.create({
        ...withoutFileFields(data),
        uploadedBy: by,
        uploadedOn: data.uploadedOn || new Date().toISOString().slice(0, 10),
      }),
    );
    try {
      return await this.attachFile(doc, file, by);
    } catch (err) {
      await this.repo.delete(doc.id);
      throw err;
    }
  }

  /** Replaces the file behind a document; the old stored file is deleted. */
  async replaceFile(id: string, file: UploadedFileLike | undefined): Promise<HrDocument> {
    const doc = await this.findOne(id);
    const by = actorOr(null);
    const previous = await this.attachments.list(HR_DOCUMENT_ATTACHMENT_TYPE, doc.id);
    const saved = await this.attachFile(doc, file, by);
    for (const a of previous) await this.attachments.remove(a.id);
    return saved;
  }

  async update(id: string, data: Partial<HrDocument>): Promise<HrDocument> {
    const entity = await this.findOne(id);
    Object.assign(entity, withoutFileFields(data));
    return this.repo.save(entity);
  }

  /** Deletes the document and the file stored for it. */
  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    const files = await this.attachments.list(HR_DOCUMENT_ATTACHMENT_TYPE, entity.id);
    await this.repo.remove(entity);
    for (const a of files) await this.attachments.remove(a.id);
  }

  private async attachFile(
    doc: HrDocument,
    file: UploadedFileLike | undefined,
    by: string,
  ): Promise<HrDocument> {
    const { fileUrl } = await this.attachments.storeForRecord(
      file,
      HR_DOCUMENT_ATTACHMENT_TYPE,
      doc.id,
      by,
    );
    doc.fileUrl = fileUrl;
    doc.fileName = file?.originalname || doc.fileName;
    doc.fileSize = formatFileSize(file?.size);
    return this.repo.save(doc);
  }
}
