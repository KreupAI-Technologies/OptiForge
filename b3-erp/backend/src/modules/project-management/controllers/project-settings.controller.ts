import { Controller, Get, Put, Post, Body, Query } from '@nestjs/common';
import { ProjectSettingsService } from '../services/project-settings.service';
import { ProjectSettingsEntity } from '../entities/project-settings.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('project-management/settings')
export class ProjectSettingsController {
  constructor(private readonly settingsService: ProjectSettingsService) {}

  @Get()
  get(@Query('companyId') companyId?: string) {
    return this.settingsService.findOne(companyId || 'default');
  }

  @Put()
  update(
    @Body(new EntityBodyPipe(ProjectSettingsEntity)) body: Partial<ProjectSettingsEntity>,
    @Query('companyId') companyId?: string,
  ) {
    return this.settingsService.upsert(companyId || body.companyId || 'default', body);
  }

  @Post('reset')
  reset(@Query('companyId') companyId?: string) {
    return this.settingsService.reset(companyId || 'default');
  }
}
