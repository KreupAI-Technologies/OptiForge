import { Body, Controller, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CollabProjectStatusDto,
  CreateCollabProjectDto,
  UpdateCollabProjectDto,
} from '../dto/supplier-collaboration-project.dto';
import { SupplierCollaborationProject } from '../entities/supplier-collaboration-project.entity';
import { SupplierCollaborationProjectService } from '../services/supplier-collaboration-project.service';

/** Joint projects with suppliers, for the Supplier Collaboration page. */
@Controller('procurement/supplier-collaboration/projects')
export class SupplierCollaborationProjectController {
  constructor(private readonly service: SupplierCollaborationProjectService) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<SupplierCollaborationProject[]> {
    return this.service.findAll(companyId, { status, supplierId });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<SupplierCollaborationProject> {
    return this.service.findOne(companyId, id);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body() dto: CreateCollabProjectDto,
  ): Promise<SupplierCollaborationProject> {
    return this.service.create(companyId, dto);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCollabProjectDto,
  ): Promise<SupplierCollaborationProject> {
    return this.service.update(companyId, id, dto);
  }

  @Post(':id/status')
  changeStatus(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: CollabProjectStatusDto,
  ): Promise<SupplierCollaborationProject> {
    return this.service.changeStatus(companyId, id, dto);
  }
}
