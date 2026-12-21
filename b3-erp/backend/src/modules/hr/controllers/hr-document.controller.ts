import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  PipeTransform,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { documentFileFilter, uploadLimits } from '../../../common/utils/file-upload.util';
import { UploadedFileLike } from '../../attachments/services/attachments.service';
import { ApiTags } from '@nestjs/swagger';
import { HrDocumentService } from '../services/hr-document.service';
import { HrDocument } from '../entities/hr-document.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
/** Decodes the JSON-encoded `meta` field of a multipart body. */
class MetaFieldPipe implements PipeTransform {
  transform(body: unknown): unknown {
    if (!body || typeof body !== 'object') return body;
    const meta = (body as { meta?: unknown }).meta;
    if (typeof meta !== 'string') return body;
    try {
      return { ...body, meta: JSON.parse(meta) };
    } catch {
      throw new BadRequestException('meta must be JSON');
    }
  }
}

@ApiTags('HR - Documents')
@Controller('hr/documents')
export class HrDocumentController {
  constructor(private readonly service: HrDocumentService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('docCategory') docCategory?: string,
  ): Promise<HrDocument[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), docCategory);
  }

  @Get('summary')
  summary(@Query('companyId') companyId: string, @Query('docCategory') docCategory?: string) {
    return this.service.summary(companyOr(companyId, 'company-1'), docCategory);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<HrDocument> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(HrDocument)) body: Partial<HrDocument> & { companyId: string },
  ): Promise<HrDocument> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  /**
   * A document with its file (multipart: `file` plus the document fields).
   * The file is kept in file storage and the row links to it.
   */
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', { fileFilter: documentFileFilter, limits: uploadLimits() }),
  )
  upload(
    @UploadedFile() file: UploadedFileLike | undefined,
    // Multipart fields arrive as text: `meta` is sent JSON-encoded.
    @Body(new MetaFieldPipe(), new EntityBodyPipe(HrDocument))
    body: Partial<HrDocument> & { companyId: string },
  ): Promise<HrDocument> {
    return this.service.createWithFile(file, {
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  /** Replaces the file of an existing document (multipart `file`). */
  @Post(':id/file')
  @UseInterceptors(
    FileInterceptor('file', { fileFilter: documentFileFilter, limits: uploadLimits() }),
  )
  replaceFile(
    @Param('id') id: string,
    @UploadedFile() file: UploadedFileLike | undefined,
  ): Promise<HrDocument> {
    return this.service.replaceFile(id, file);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(HrDocument)) body: Partial<HrDocument>,
  ): Promise<HrDocument> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
