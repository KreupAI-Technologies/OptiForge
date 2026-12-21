import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmDesignAssetsService } from '../services/pm-design-assets.service';
import { PmDesignAssetEntity } from '../entities/pm-design-asset.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/design-assets')
export class PmDesignAssetsController {
  constructor(private readonly service: PmDesignAssetsService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'default'), status, projectId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(PmDesignAssetEntity, { deny: ['version', 'isLatest'] }))
    body: Partial<PmDesignAssetEntity>,
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmDesignAssetEntity)) body: Partial<PmDesignAssetEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
