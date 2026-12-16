import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import {
  AssignInformationRequestDto,
  CancelInformationRequestDto,
  CreateInformationRequestDto,
  InformationRequestNoteDto,
  RespondInformationRequestDto,
  UpdateInformationRequestDto,
} from './dto/information-request.dto';
import { InformationRequestService } from './services/information-request.service';

/** Customer and lead information requests and their answer workflow. */
@Controller('crm/information-requests')
export class InformationRequestController {
  constructor(private readonly service: InformationRequestService) {}

  /** status: one or several, comma separated. */
  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('customerId') customerId?: string,
    @Query('leadId') leadId?: string,
    @Query('assignedTo') assignedTo?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAll({ status, customerId, leadId, assignedTo, search });
  }

  @Get('stats')
  stats() {
    return this.service.stats();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: CreateInformationRequestDto) {
    return this.service.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: UpdateInformationRequestDto) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Post(':id/assign')
  assign(@Param('id') id: string, @Body() body: AssignInformationRequestDto) {
    return this.service.assign(id, body);
  }

  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.service.start(id);
  }

  @Post(':id/await-customer')
  awaitCustomer(@Param('id') id: string, @Body() body: InformationRequestNoteDto) {
    return this.service.awaitCustomer(id, body.note);
  }

  @Post(':id/respond')
  respond(@Param('id') id: string, @Body() body: RespondInformationRequestDto) {
    return this.service.respond(id, body.response);
  }

  @Post(':id/close')
  close(@Param('id') id: string, @Body() body: InformationRequestNoteDto) {
    return this.service.close(id, body.note);
  }

  @Post(':id/reopen')
  reopen(@Param('id') id: string, @Body() body: InformationRequestNoteDto) {
    return this.service.reopen(id, body.note);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() body: CancelInformationRequestDto) {
    return this.service.cancel(id, body.reason);
  }
}
