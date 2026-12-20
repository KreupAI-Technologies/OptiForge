import { Body, Controller, Get, Put } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { ProjectSettingsService } from '../services/project-settings.service';
import { ProjectService } from '../project.service';

export class UpdateProjectSettingsDto {
  @IsString()
  @MaxLength(10)
  defaultProjectPrefix: string;
}

/** The signed-in company's project settings (company from the session, never the request). */
@Controller('project-management/settings')
export class ProjectSettingsController {
  constructor(
    private readonly settingsService: ProjectSettingsService,
    private readonly projects: ProjectService,
  ) {}

  @Get()
  async get() {
    const settings = await this.settingsService.findOne();
    return { ...settings, nextProjectNumber: await this.projects.nextProjectNumber() };
  }

  @Put()
  async update(@Body() body: UpdateProjectSettingsDto) {
    const settings = await this.settingsService.update(body);
    return { ...settings, nextProjectNumber: await this.projects.nextProjectNumber() };
  }
}
