import { createReadStream } from 'fs';
import { Body, Controller, Get, Param, Post, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../../common/decorators/public.decorator';
import { AnswerClientApprovalDto, SignHandoverDto } from '../dto/pm-execution.dto';
import { ClientApprovalService } from '../services/client-approval.service';

/**
 * The pages a client opens from a link, without an account. The secret in the
 * path is the only key; nothing here lists or searches.
 */
@Public()
@Controller('api/public-approvals')
export class PublicApprovalController {
  constructor(private readonly service: ClientApprovalService) {}

  @Get('handover/:certificateId')
  openHandover(@Param('certificateId') certificateId: string) {
    return this.service.openHandover(certificateId);
  }

  @Post('handover/:certificateId/sign')
  signHandover(@Param('certificateId') certificateId: string, @Body() body: SignHandoverDto) {
    return this.service.signHandover(certificateId, body);
  }

  @Get(':token')
  open(@Param('token') token: string) {
    return this.service.open(token);
  }

  @Get(':token/file')
  async file(
    @Param('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | void> {
    const target = await this.service.file(token);
    if (target.kind === 'redirect') {
      res.redirect(302, target.url);
      return;
    }
    res.set({
      'Content-Type': target.attachment.mimeType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(target.attachment.fileName || 'file')}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(createReadStream(target.absolutePath));
  }

  @Post(':token/answer')
  answer(@Param('token') token: string, @Body() body: AnswerClientApprovalDto) {
    return this.service.answer(token, body);
  }
}
