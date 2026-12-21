import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  Body,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import { Attachment } from '../entities/attachment.entity';
import { AttachmentsService, UploadedFileLike } from '../services/attachments.service';
import { AttachmentCaller, assertAttachmentAccess } from '../attachment-access';

/** Upload cap; ATTACHMENT_MAX_MB overrides (default 25 MB). */
const MAX_BYTES = (Number(process.env.ATTACHMENT_MAX_MB) || 25) * 1024 * 1024;
const UPLOAD = { limits: { fileSize: MAX_BYTES, files: 1 } };

type Req = { user?: AttachmentCaller & { employeeId?: string | null } };

/** A quoted-string-safe file name for Content-Disposition. */
const asciiName = (name: string | null | undefined) =>
  String(name || 'file').replace(/[^\x20-\x7e]|["\\]/g, '_');

/**
 * Files attached to records. Every call checks the caller may see (or change)
 * the record the files belong to: see attachment-access.ts.
 */
@ApiTags('Attachments')
@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly service: AttachmentsService) {}

  /** Upload one file (multipart/form-data, field name "file"). */
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', UPLOAD))
  async upload(
    @UploadedFile() file: UploadedFileLike,
    @Body()
    body: { entityType?: string; entityId?: string },
    @Req() req: Req,
  ): Promise<Attachment> {
    if (!file) {
      throw new BadRequestException('No file provided (field name must be "file").');
    }
    const entityType = body?.entityType || 'generic';
    const entityId = body?.entityId || 'unassigned';
    const own = await this.service.callerEmployeeId(req.user);
    assertAttachmentAccess(req.user, 'upload', { entityType, entityId }, own);
    // The uploader is the signed-in user, never a name the client sends.
    return this.service.store(
      file,
      entityType,
      entityId,
      req.user?.username ?? req.user?.id ?? null,
    );
  }

  /**
   * Parse an uploaded spreadsheet into JSON rows without persisting it.
   * Used by bulk-import flows (e.g. HR bulk punch).
   */
  @Post('parse-spreadsheet')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', UPLOAD))
  async parseSpreadsheet(
    @UploadedFile() file: UploadedFileLike,
  ): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
    if (!file) {
      throw new BadRequestException('No file provided (field name must be "file").');
    }
    return this.service.parseSpreadsheet(file);
  }

  /** List attachments for an owning record. */
  @Get()
  async list(
    @Query('entityType') entityType: string,
    @Query('entityId') entityId: string,
    @Req() req: Req,
  ): Promise<Attachment[]> {
    if (!entityType || !entityId) {
      throw new BadRequestException('entityType and entityId query params are required.');
    }
    const rows = await this.service.list(entityType, entityId);
    const own = await this.service.callerEmployeeId(req.user);
    try {
      assertAttachmentAccess(req.user, 'view', { entityType, entityId }, own);
      return rows;
    } catch (err) {
      // Without access to the record, only the files you uploaded yourself.
      const mine = rows.filter(
        (a) =>
          a.uploadedBy && (a.uploadedBy === req.user?.username || a.uploadedBy === req.user?.id),
      );
      if (mine.length) return mine;
      throw err;
    }
  }

  /**
   * Download the raw file. S3-backed objects are served via a 302 redirect to a
   * short-lived presigned URL; local files are streamed with their stored
   * content-type (byte-identical to the historical behavior).
   */
  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
    @Req() req: Req,
  ): Promise<StreamableFile | void> {
    const row = await this.service.getOne(id);
    assertAttachmentAccess(req.user, 'view', row, await this.service.callerEmployeeId(req.user));
    const target = await this.service.getDownloadTarget(id);
    if (target.kind === 'redirect') {
      res.redirect(302, target.url);
      return;
    }
    res.set({
      'Content-Type': target.attachment.mimeType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${asciiName(target.attachment.fileName)}"; filename*=UTF-8''${encodeURIComponent(target.attachment.fileName || 'file')}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(createReadStream(target.absolutePath));
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: Req): Promise<{ success: boolean }> {
    const row = await this.service.getOne(id);
    assertAttachmentAccess(req.user, 'delete', row, await this.service.callerEmployeeId(req.user));
    await this.service.remove(id);
    return { success: true };
  }
}
