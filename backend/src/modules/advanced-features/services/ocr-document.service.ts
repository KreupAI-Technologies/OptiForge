import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AttachmentsService,
  UploadedFileLike,
} from '../../attachments/services/attachments.service';
import { TenantContext, runAsCompany } from '../../../common/tenancy/tenant-context';
import { OCR_IMAGE_TYPES, OCR_PDF_TYPE, OcrEngineService } from './ocr-engine.service';
import { OCR_DOC_TYPES, OcrField, extractOcrFields } from './ocr-fields';

export const OCR_ATTACHMENT_TYPE = 'ocr_document';
export const OCR_MAX_BYTES = 10 * 1024 * 1024;
/** Kept on the row; the full text can be long for multi-page PDFs. */
const MAX_TEXT_CHARS = 100_000;

/** What ocr_documents.extracted_fields holds. */
export interface OcrPayload {
  attachmentId?: string;
  fileUrl?: string;
  mimeType?: string;
  fields?: OcrField[];
  text?: string;
  pages?: number;
  method?: string;
  error?: string;
  uploadedBy?: string | null;
}

/**
 * OCR documents: an upload is stored as an attachment, queued, and read by
 * OcrEngineService in the background. The row moves queued -> processing ->
 * completed | failed, with the text, the fields found and the engine's
 * confidence. A failed or finished document can be run again.
 */
@Injectable()
export class OcrDocumentService {
  private readonly logger = new Logger(OcrDocumentService.name);
  /** Rows being read by this process, so a reprocess cannot run them twice. */
  private readonly running = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly attachments: AttachmentsService,
    private readonly engine: OcrEngineService,
  ) {}

  static mimeOf(file: UploadedFileLike): string {
    const m = (file.mimetype || '').toLowerCase();
    if (m === 'image/jpg') return 'image/jpeg';
    if (m && m !== 'application/octet-stream') return m;
    const ext = (file.originalname || '').toLowerCase().split('.').pop();
    const byExt: Record<string, string> = {
      pdf: OCR_PDF_TYPE,
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      tif: 'image/tiff',
      tiff: 'image/tiff',
      webp: 'image/webp',
      bmp: 'image/bmp',
    };
    return byExt[ext ?? ''] ?? m;
  }

  async upload(file: UploadedFileLike | undefined, docType: string | undefined) {
    if (!file) throw new BadRequestException('A file is required');
    const mime = OcrDocumentService.mimeOf(file);
    if (mime !== OCR_PDF_TYPE && !OCR_IMAGE_TYPES.includes(mime)) {
      throw new BadRequestException('Upload a PDF or an image (PNG, JPG, TIFF, WebP, BMP)');
    }
    if (file.size > OCR_MAX_BYTES) throw new BadRequestException('Files up to 10 MB can be read');
    const type = docType || 'invoice';
    if (!(OCR_DOC_TYPES as readonly string[]).includes(type)) {
      throw new BadRequestException(`docType must be one of ${OCR_DOC_TYPES.join(', ')}`);
    }
    const ctx = TenantContext.current();
    const companyId = ctx?.companyId;
    if (!companyId) throw new BadRequestException('Choose a company before uploading documents');
    const uploadedBy = ctx?.username ?? ctx?.userId ?? null;

    const row = await this.prisma.ocrDocument.create({
      data: {
        companyId,
        fileName: file.originalname || 'document',
        docType: type,
        status: 'queued',
      },
    });
    const { attachment, fileUrl } = await this.attachments.storeForRecord(
      { ...file, mimetype: mime },
      OCR_ATTACHMENT_TYPE,
      row.id,
      ctx?.userId ?? null,
    );
    const payload: OcrPayload = {
      attachmentId: attachment.id,
      fileUrl,
      mimeType: mime,
      uploadedBy,
    };
    const saved = await this.prisma.ocrDocument.update({
      where: { id: row.id },
      data: { extractedFields: payload as object },
    });
    this.schedule(saved.id, companyId, uploadedBy ?? 'ocr');
    return this.view(saved);
  }

  async findOne(id: string) {
    const row = await this.prisma.ocrDocument.findFirst({ where: { id } });
    if (!row) throw new NotFoundException('OCR document not found');
    return this.view(row, true);
  }

  async reprocess(id: string) {
    const row = await this.prisma.ocrDocument.findFirst({ where: { id } });
    if (!row) throw new NotFoundException('OCR document not found');
    if (this.running.has(id)) throw new ConflictException('This document is being read right now');
    const payload = (row.extractedFields ?? {}) as OcrPayload;
    if (!payload.attachmentId)
      throw new BadRequestException('The original file of this document was not kept');
    const ctx = TenantContext.current();
    const saved = await this.prisma.ocrDocument.update({
      where: { id },
      data: {
        status: 'queued',
        processedAt: null,
        confidence: 0,
        extractedFields: { ...payload, error: undefined } as object,
      },
    });
    this.schedule(id, row.companyId, ctx?.username ?? 'ocr');
    return this.view(saved);
  }

  /** Runs after the response; the row records the outcome. */
  private schedule(id: string, companyId: string, actor: string) {
    setImmediate(() => {
      void runAsCompany(companyId, actor, () => this.process(id)).catch((err) =>
        this.logger.error(`OCR ${id} crashed: ${(err as Error)?.message ?? err}`),
      );
    });
  }

  /** Reads one document. Public for tests and for a later job runner. */
  async process(id: string): Promise<void> {
    if (this.running.has(id)) return;
    this.running.add(id);
    let payload: OcrPayload = {};
    try {
      const row = await this.prisma.ocrDocument.findFirst({ where: { id } });
      if (!row) return;
      payload = (row.extractedFields ?? {}) as OcrPayload;
      await this.prisma.ocrDocument.update({ where: { id }, data: { status: 'processing' } });
      if (!payload.attachmentId) throw new Error('The original file was not kept');
      const { attachment, bytes } = await this.attachments.readBytes(payload.attachmentId);
      const result = await this.engine.recognize(bytes, payload.mimeType || attachment.mimeType);
      const text = result.text.trim();
      const fields = extractOcrFields(text, row.docType);
      const next: OcrPayload = {
        ...payload,
        error: text ? undefined : 'No text could be read from this document',
        text: text.slice(0, MAX_TEXT_CHARS),
        fields,
        pages: result.pages,
        method: result.method,
      };
      await this.prisma.ocrDocument.update({
        where: { id },
        data: {
          status: text ? 'completed' : 'failed',
          confidence: text ? Number(result.confidence.toFixed(3)) : 0,
          extractedFields: next as object,
          processedAt: new Date(),
        },
      });
    } catch (err) {
      const message = (err as Error)?.message ?? String(err);
      this.logger.warn(`OCR ${id} failed: ${message}`);
      await this.prisma.ocrDocument
        .update({
          where: { id },
          data: {
            status: 'failed',
            confidence: 0,
            extractedFields: { ...payload, error: message.slice(0, 500) } as object,
            processedAt: new Date(),
          },
        })
        .catch(() => undefined);
    } finally {
      this.running.delete(id);
    }
  }

  /** Lists leave the full text out; the detail view includes it. */
  private view(
    row: {
      id: string;
      fileName: string;
      docType: string;
      status: string;
      confidence: number;
      uploadedAt: Date;
      processedAt: Date | null;
      extractedFields: unknown;
    },
    withText = false,
  ) {
    const p = (row.extractedFields ?? {}) as OcrPayload;
    return {
      id: row.id,
      fileName: row.fileName,
      docType: row.docType,
      status: row.status,
      confidence: row.confidence,
      uploadedAt: row.uploadedAt,
      processedAt: row.processedAt,
      fileUrl: p.fileUrl ?? null,
      fields: p.fields ?? [],
      pages: p.pages ?? null,
      method: p.method ?? null,
      error: p.error ?? null,
      uploadedBy: p.uploadedBy ?? null,
      ...(withText ? { text: p.text ?? '' } : {}),
    };
  }

  async list() {
    const rows = await this.prisma.ocrDocument.findMany({
      orderBy: { uploadedAt: 'desc' },
      take: 200,
    });
    return { data: rows.map((r) => this.view(r)), total: rows.length };
  }
}
