import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ProjectTemplatesService } from '../services/project-templates.service';
import { ProjectTemplateEntity } from '../entities/project-template.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/templates')
export class ProjectTemplatesController {
  constructor(private readonly templatesService: ProjectTemplatesService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.templatesService.findAll(companyOr(companyId, 'default'));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.templatesService.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(ProjectTemplateEntity)) body: Partial<ProjectTemplateEntity>) {
    return this.templatesService.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProjectTemplateEntity)) body: Partial<ProjectTemplateEntity>,
  ) {
    return this.templatesService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.templatesService.remove(id);
  }
}
