import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ItilLifecycleService, RecordType } from '../services/itil-lifecycle.service';
import {
  ChangeFieldsDto,
  CompleteChangeDto,
  CreateChangeDto,
  ItilNoteDto,
  ItilNotesDto,
  ItilReasonDto,
  NotifyIncidentDto,
  RootCauseDto,
  StartRcaDto,
} from '../dto/support-itil.dto';

const TYPES: Record<string, RecordType> = {
  changes: 'change',
  problems: 'problem',
  incidents: 'incident',
};

/**
 * ITIL lifecycles: change requests (draft → submitted → approved/scheduled →
 * implementing ⇄ on hold → review → closed; rejected; cancelled), problem
 * RCA and known errors, incident notification, and notes on all three.
 */
@ApiTags('Support ITIL')
@Controller('support/itil')
export class ItilLifecycleController {
  constructor(private readonly itil: ItilLifecycleService) {}

  // ─── Changes ──
  @Get('changes')
  listChanges(
    @Query('status') status?: string,
    @Query('changeType') changeType?: string,
    @Query('search') search?: string,
  ) {
    return this.itil.listChanges({ status, changeType, search });
  }

  @Get('changes/:id')
  getChange(@Param('id', ParseUUIDPipe) id: string) {
    return this.itil.getChange(id);
  }

  @Post('changes')
  createChange(@Body() dto: CreateChangeDto) {
    return this.itil.createChange(dto);
  }

  @Put('changes/:id')
  updateChange(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeFieldsDto) {
    return this.itil.updateChange(id, dto);
  }

  @Post('changes/:id/submit')
  submit(@Param('id', ParseUUIDPipe) id: string) {
    return this.itil.submitChange(id);
  }

  @Post('changes/:id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItilNotesDto) {
    return this.itil.decideChange(id, true, dto.notes);
  }

  @Post('changes/:id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItilReasonDto) {
    return this.itil.decideChange(id, false, dto.reason);
  }

  @Post('changes/:id/start')
  start(@Param('id', ParseUUIDPipe) id: string) {
    return this.itil.startChange(id);
  }

  @Post('changes/:id/hold')
  hold(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItilReasonDto) {
    return this.itil.holdChange(id, dto.reason);
  }

  @Post('changes/:id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteChangeDto) {
    return this.itil.completeChange(id, dto);
  }

  @Post('changes/:id/review')
  review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItilReasonDto) {
    return this.itil.reviewChange(id, dto.reason);
  }

  @Post('changes/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItilReasonDto) {
    return this.itil.cancelChange(id, dto.reason);
  }

  // ─── Problems ──
  @Get('problems/:id/detail')
  problem(@Param('id', ParseUUIDPipe) id: string) {
    return this.itil.getProblem(id);
  }

  @Post('problems/:id/start-rca')
  startRca(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StartRcaDto) {
    return this.itil.startRca(id, dto);
  }

  @Post('problems/:id/root-cause')
  rootCause(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RootCauseDto) {
    return this.itil.recordRootCause(id, dto);
  }

  @Post('problems/:id/resolve')
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItilNotesDto) {
    return this.itil.resolveProblem(id, dto.notes);
  }

  @Post('problems/:id/close')
  close(@Param('id', ParseUUIDPipe) id: string) {
    return this.itil.closeProblem(id);
  }

  // ─── Incidents ──
  @Get('incidents/:id/contacts')
  contacts(@Param('id', ParseUUIDPipe) id: string) {
    return this.itil.incidentContacts(id);
  }

  @Post('incidents/:id/notify')
  notify(@Param('id', ParseUUIDPipe) id: string, @Body() dto: NotifyIncidentDto) {
    return this.itil.notifyIncident(id, dto.message);
  }

  // ─── Notes ──
  @Get(':type/:id/notes')
  notes(@Param('type') type: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.itil.listNotes(this.type(type), id);
  }

  @Post(':type/:id/notes')
  addNote(
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ItilNoteDto,
  ) {
    return this.itil.addNote(this.type(type), id, dto.content);
  }

  private type(t: string): RecordType {
    const found = TYPES[t];
    if (!found) throw new BadRequestException('Notes are kept on changes, problems and incidents');
    return found;
  }
}
