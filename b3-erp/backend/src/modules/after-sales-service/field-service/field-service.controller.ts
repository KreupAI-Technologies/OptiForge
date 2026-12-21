import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  AssignFieldJobDto,
  CancelFieldJobDto,
  CompleteFieldJobDto,
  CreateFieldJobDto,
  FieldJobNoteDto,
  OptimizeRouteDto,
  RescheduleFieldJobDto,
  TechnicianDto,
  TechnicianStatusDto,
  UpdateFieldJobDto,
} from '../dto/field-service.dto';
import { FieldServiceService } from './field-service.service';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Field service: jobs (technician visits), dispatch, technician routing and
 * the technician register. The acting user always comes from the session.
 */
@Controller('after-sales/field-service')
export class FieldServiceController {
  constructor(private readonly service: FieldServiceService) {}

  @Post('jobs')
  createJob(@Body() body: CreateFieldJobDto) {
    return this.service.createJob(body);
  }

  /** status: one or several, comma separated. from / to: YYYY-MM-DD. */
  @Get('jobs')
  findAllJobs(
    @Query('status') status?: string,
    @Query('technicianId') technicianId?: string,
    @Query('customerId') customerId?: string,
    @Query('serviceRequestId') serviceRequestId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAllJobs({
      status,
      technicianId,
      customerId,
      serviceRequestId,
      from,
      to,
      search,
    });
  }

  @Get('jobs/statistics')
  getStatistics() {
    return this.service.getStatistics();
  }

  @Get('dispatch-board')
  dispatchBoard(@Query('date') date?: string) {
    return this.service.dispatchBoard(date || today());
  }

  @Get('routes/:technicianId')
  route(@Param('technicianId') technicianId: string, @Query('date') date?: string) {
    return this.service.route(technicianId, date || today());
  }

  @Post('routes/optimize')
  optimizeRoute(@Body() body: OptimizeRouteDto) {
    return this.service.optimizeRoute(body.technicianId, body.date);
  }

  @Get('technicians')
  listTechnicians(@Query('includeInactive') includeInactive?: string) {
    return this.service.listTechnicians(includeInactive === 'true');
  }

  @Post('technicians')
  createTechnician(@Body() body: TechnicianDto) {
    return this.service.createTechnician(body);
  }

  @Put('technicians/:id')
  updateTechnician(@Param('id') id: string, @Body() body: TechnicianDto) {
    return this.service.updateTechnician(id, body);
  }

  @Post('technicians/:id/status')
  setTechnicianStatus(@Param('id') id: string, @Body() body: TechnicianStatusDto) {
    return this.service.setTechnicianStatus(id, body);
  }

  @Get('technicians/:id/performance')
  technicianPerformance(@Param('id') id: string) {
    return this.service.technicianPerformance(id);
  }

  @Delete('technicians/:id')
  deactivateTechnician(@Param('id') id: string) {
    return this.service.deactivateTechnician(id);
  }

  @Get('jobs/:id')
  findOneJob(@Param('id') id: string) {
    return this.service.findOneJob(id);
  }

  @Get('jobs/:id/suggestions')
  suggestions(@Param('id') id: string) {
    return this.service.suggestTechnicians(id);
  }

  @Patch('jobs/:id')
  updateJob(@Param('id') id: string, @Body() body: UpdateFieldJobDto) {
    return this.service.updateJob(id, body);
  }

  @Post('jobs/:id/assign')
  assign(@Param('id') id: string, @Body() body: AssignFieldJobDto) {
    return this.service.assignEngineer(id, body);
  }

  @Post('jobs/:id/unassign')
  unassign(@Param('id') id: string, @Body() body: FieldJobNoteDto) {
    return this.service.unassign(id, body.note);
  }

  @Post('jobs/:id/reschedule')
  reschedule(@Param('id') id: string, @Body() body: RescheduleFieldJobDto) {
    return this.service.rescheduleJob(id, body);
  }

  @Post('jobs/:id/dispatch')
  dispatch(@Param('id') id: string, @Body() body: FieldJobNoteDto) {
    return this.service.dispatchJob(id, body.note);
  }

  /** Technician on site. note: optional "lat,lng" of the check-in. */
  @Post('jobs/:id/start')
  start(@Param('id') id: string, @Body() body: FieldJobNoteDto) {
    return this.service.startJob(id, body.note);
  }

  @Post('jobs/:id/complete')
  complete(@Param('id') id: string, @Body() body: CompleteFieldJobDto) {
    return this.service.completeJob(id, body);
  }

  @Post('jobs/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: CancelFieldJobDto) {
    return this.service.cancelJob(id, body.reason);
  }

  @Post('jobs/:id/notes')
  addNote(@Param('id') id: string, @Body() body: CancelFieldJobDto) {
    return this.service.addNote(id, body.reason);
  }

  @Delete('jobs/:id')
  removeJob(@Param('id') id: string) {
    return this.service.removeJob(id);
  }
}
