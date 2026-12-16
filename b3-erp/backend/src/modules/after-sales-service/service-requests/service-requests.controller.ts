import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  AssignServiceRequestDto,
  CloseServiceRequestDto,
  CreateServiceRequestDto,
  EscalateServiceRequestDto,
  RequiredNoteDto,
  ResolveServiceRequestDto,
  ServiceRequestNoteDto,
} from '../dto/create-service-request.dto';
import { SlaPolicyDto } from '../dto/sla-policy.dto';
import { UpdateServiceRequestDto } from '../dto/update-service-request.dto';
import { ServiceRequestsService } from './service-requests.service';

/** After-sales service requests: lifecycle, SLA tracking and escalations. */
@Controller('after-sales/service-requests')
export class ServiceRequestsController {
  constructor(private readonly service: ServiceRequestsService) {}

  @Post()
  create(@Body() body: CreateServiceRequestDto) {
    return this.service.create(body);
  }

  /** status / priority / slaStatus: one or several, comma separated. */
  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('customerId') customerId?: string,
    @Query('assignedTo') assignedTo?: string,
    @Query('slaStatus') slaStatus?: string,
    @Query('escalated') escalated?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAll({
      status,
      priority,
      customerId,
      assignedTo,
      slaStatus,
      escalated: escalated === 'true',
      search,
    });
  }

  @Get('sla-dashboard')
  slaDashboard() {
    return this.service.slaDashboard();
  }

  @Get('statistics')
  statistics() {
    return this.service.slaDashboard();
  }

  @Get('sla-policies')
  listPolicies() {
    return this.service.listPolicies();
  }

  @Post('sla-policies')
  createPolicy(@Body() body: SlaPolicyDto) {
    return this.service.createPolicy(body);
  }

  @Put('sla-policies/:policyId')
  updatePolicy(@Param('policyId') id: string, @Body() body: SlaPolicyDto) {
    return this.service.updatePolicy(id, body);
  }

  @Delete('sla-policies/:policyId')
  removePolicy(@Param('policyId') id: string) {
    return this.service.removePolicy(id);
  }

  /** Raise open requests whose SLA escalation steps have been reached. */
  @Post('escalations/run')
  runEscalations() {
    return this.service.runEscalations();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdateServiceRequestDto) {
    return this.service.update(id, body);
  }

  @Post(':id/acknowledge')
  acknowledge(@Param('id') id: string, @Body() body: ServiceRequestNoteDto) {
    return this.service.acknowledge(id, body.note);
  }

  @Post(':id/assign')
  assign(@Param('id') id: string, @Body() body: AssignServiceRequestDto) {
    return this.service.assign(id, body);
  }

  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.service.start(id);
  }

  @Post(':id/hold')
  hold(@Param('id') id: string, @Body() body: RequiredNoteDto) {
    return this.service.hold(id, body.note);
  }

  @Post(':id/resume')
  resume(@Param('id') id: string, @Body() body: ServiceRequestNoteDto) {
    return this.service.resume(id, body.note);
  }

  @Post(':id/resolve')
  resolve(@Param('id') id: string, @Body() body: ResolveServiceRequestDto) {
    return this.service.resolve(id, body);
  }

  @Post(':id/close')
  close(@Param('id') id: string, @Body() body: CloseServiceRequestDto) {
    return this.service.close(id, body);
  }

  @Post(':id/reopen')
  reopen(@Param('id') id: string, @Body() body: RequiredNoteDto) {
    return this.service.reopen(id, body.note);
  }

  @Post(':id/escalate')
  escalate(@Param('id') id: string, @Body() body: EscalateServiceRequestDto) {
    return this.service.escalate(id, body.reason, body.escalateTo);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() body: RequiredNoteDto) {
    return this.service.cancel(id, body.note);
  }

  @Post(':id/notes')
  addNote(@Param('id') id: string, @Body() body: RequiredNoteDto) {
    return this.service.addNote(id, body.note);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
