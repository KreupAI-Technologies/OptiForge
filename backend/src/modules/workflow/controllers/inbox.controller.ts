import { Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { InboxActionDto, InboxMarksDto, InboxQueryDto } from '../dto/inbox.dto';
import { InboxService } from '../services/inbox.service';

/** The signed-in user's workflow inbox. Nobody reads or marks someone else's here. */
@Controller('workflow/inbox')
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get()
  list(@Req() req: any, @Query() query: InboxQueryDto) {
    return this.inbox.list(req.user ?? {}, query);
  }

  @Get('people')
  people(@Req() req: any) {
    return this.inbox.colleagues(req.user ?? {});
  }

  /** Approve, reject, send back or delegate up to 100 items at once. */
  @Post('action')
  @HttpCode(200)
  act(@Req() req: any, @Body() body: InboxActionDto) {
    return this.inbox.act(req.user ?? {}, body);
  }

  @Post('marks')
  @HttpCode(200)
  mark(@Req() req: any, @Body() body: InboxMarksDto) {
    return this.inbox.mark(req.user ?? {}, body);
  }

  /** `ref` is the item's key, or the number of the record, such as PR-2026-0001. */
  @Get(':ref')
  detail(@Req() req: any, @Param('ref') ref: string) {
    return this.inbox.detail(req.user ?? {}, ref);
  }
}
