import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsIn, IsOptional } from 'class-validator';
import { AdvancedFeaturesService } from './services/advanced-features.service';
import { OCR_MAX_BYTES, OcrDocumentService } from './services/ocr-document.service';
import { OCR_DOC_TYPES } from './services/ocr-fields';
import { UploadedFileLike } from '../attachments/services/attachments.service';
import { TenantContext } from '../../common/tenancy/tenant-context';

export class UploadOcrDocumentDto {
  @IsOptional()
  @IsIn(OCR_DOC_TYPES as unknown as string[])
  docType?: string;
}

/** The signed-in company (the Prisma tenant scope replaces any value passed). */
const company = () => TenantContext.companyId() ?? '';

/**
 * Advanced Features API (global prefix /api/v1):
 *   GET  /advanced-features/ai-insights                 AI insights
 *   GET  /advanced-features/ai-insights/stats            insight aggregate stats
 *   GET  /advanced-features/ocr-documents                OCR documents (newest first)
 *   GET  /advanced-features/ocr-documents/stats          OCR aggregate stats
 *   POST /advanced-features/ocr-documents                upload (multipart `file`, `docType`) and read it
 *   GET  /advanced-features/ocr-documents/:id            one document with its full text
 *   POST /advanced-features/ocr-documents/:id/reprocess  read the stored file again
 */
@Controller('advanced-features')
export class AdvancedFeaturesController {
  constructor(
    private readonly service: AdvancedFeaturesService,
    private readonly ocr: OcrDocumentService,
  ) {}

  @Get('ai-insights')
  listInsights() {
    return this.service.listInsights(company());
  }

  @Get('ai-insights/stats')
  insightStats() {
    return this.service.insightStats(company());
  }

  @Get('ocr-documents')
  listOcrDocuments() {
    return this.ocr.list();
  }

  @Get('ocr-documents/stats')
  ocrStats() {
    return this.service.ocrStats(company());
  }

  @Post('ocr-documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: OCR_MAX_BYTES } }))
  uploadOcrDocument(
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body() body: UploadOcrDocumentDto,
  ) {
    if (!file) throw new BadRequestException('A file is required');
    return this.ocr.upload(file, body?.docType);
  }

  @Get('ocr-documents/:id')
  getOcrDocument(@Param('id', ParseUUIDPipe) id: string) {
    return this.ocr.findOne(id);
  }

  @Post('ocr-documents/:id/reprocess')
  reprocessOcrDocument(@Param('id', ParseUUIDPipe) id: string) {
    return this.ocr.reprocess(id);
  }
}
