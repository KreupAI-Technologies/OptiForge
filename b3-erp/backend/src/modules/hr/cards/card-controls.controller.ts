import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsNumber, IsOptional, Min } from 'class-validator';
import { CardNoteDto, CardReasonDto, ReceiptDto, ReconcileDto } from './card-controls.dto';
import { CardControlsService } from './card-controls.service';

class RefreshDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  statementAmount?: number;
}

@ApiTags('HR - Corporate Card Controls')
@Controller('hr/cards')
export class CardControlsController {
  constructor(private readonly service: CardControlsService) {}

  @Post(':id/block')
  block(@Param('id') id: string, @Body() body: CardReasonDto) {
    return this.service.block(id, body.reason);
  }

  @Post(':id/unblock')
  unblock(@Param('id') id: string) {
    return this.service.unblock(id);
  }

  @Post('transactions/:id/approve')
  approve(@Param('id') id: string, @Body() body: CardNoteDto) {
    return this.service.approve(id, body.note);
  }

  @Post('transactions/:id/reject')
  reject(@Param('id') id: string, @Body() body: CardReasonDto) {
    return this.service.reject(id, body.reason);
  }

  @Post('transactions/:id/review')
  review(@Param('id') id: string, @Body() body: CardNoteDto) {
    return this.service.review(id, body.note);
  }

  @Post('transactions/:id/receipt')
  receipt(@Param('id') id: string, @Body() body: ReceiptDto) {
    return this.service.attachReceipt(id, body.receiptUrl, body.fileName);
  }

  @Get('reconciliations')
  reconciliations() {
    return this.service.list();
  }

  @Post('reconciliations')
  reconcile(@Body() body: ReconcileDto) {
    return this.service.reconcile(body);
  }

  @Post('reconciliations/:id/refresh')
  refresh(@Param('id') id: string, @Body() body: RefreshDto) {
    return this.service.refresh(id, body.statementAmount);
  }
}
