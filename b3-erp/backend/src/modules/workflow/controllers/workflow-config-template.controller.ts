import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { WorkflowConfigTemplate } from '../entities/workflow-config-template.entity';
import { WorkflowConfigTemplateService } from '../services/workflow-config-template.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';

// The caller's company; the header only applies to an unscoped system admin.
const company = (header?: string) => companyOr(header, 'default');
@Controller('workflow/config-templates')
export class WorkflowConfigTemplateController {
  constructor(
    private readonly configTemplateService: WorkflowConfigTemplateService,
  ) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(WorkflowConfigTemplate)) data: Partial<WorkflowConfigTemplate>,
  ): Promise<WorkflowConfigTemplate> {
    return this.configTemplateService.create(company(companyId), data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
  ): Promise<WorkflowConfigTemplate[]> {
    return this.configTemplateService.findAll(company(companyId), { status, category });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<WorkflowConfigTemplate> {
    return this.configTemplateService.findOne(company(companyId), id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(WorkflowConfigTemplate)) data: Partial<WorkflowConfigTemplate>,
  ): Promise<WorkflowConfigTemplate> {
    return this.configTemplateService.update(company(companyId), id, data);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.configTemplateService.delete(company(companyId), id);
  }
}
