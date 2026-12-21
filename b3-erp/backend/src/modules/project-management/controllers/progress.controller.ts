import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ProgressService } from '../services/progress.service';
import { ProgressEntryEntity } from '../entities/progress-entry.entity';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { ProgressKpiDto, ProgressReviewDto } from '../dto/progress.dto';

@Controller('project-management/progress')
export class ProgressController {
  constructor(private readonly service: ProgressService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string, @Query('status') status?: string) {
    return this.service.findAll(companyOr(companyId, 'default'), status);
  }

  @Get('kpis')
  kpis(@Query('projectId') projectId?: string) {
    return this.service.getKpis(projectId);
  }

  @Put('kpis')
  setKpis(@Body() dto: ProgressKpiDto) {
    return this.service.setKpis(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(ProgressEntryEntity)) body: Partial<ProgressEntryEntity>) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProgressEntryEntity)) body: Partial<ProgressEntryEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.service.submit(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ProgressReviewDto) {
    return this.service.approve(id, dto.notes);
  }

  @Post(':id/return')
  returnToDraft(@Param('id') id: string, @Body() dto: ProgressReviewDto) {
    return this.service.returnToDraft(id, dto.notes);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
