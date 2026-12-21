import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { DieToolAssetService } from '../services/die-tool-asset.service';
import { DieToolAsset } from '../entities/die-tool-asset.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@ApiTags('Production - Dies & Tools')
@Controller('production/die-tool-assets')
export class DieToolAssetController {
  constructor(private readonly service: DieToolAssetService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new die/tool asset' })
  @ApiResponse({ status: HttpStatus.CREATED })
  async create(
    @Body(new EntityBodyPipe(DieToolAsset)) createDto: Partial<DieToolAsset>,
  ): Promise<DieToolAsset> {
    return this.service.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all die/tool assets' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  async findAll(
    @Query('status') status?: string,
    @Query('type') type?: string,
  ): Promise<DieToolAsset[]> {
    return this.service.findAll({ status, type });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get die/tool asset by ID' })
  @ApiParam({ name: 'id' })
  async findOne(@Param('id') id: string): Promise<DieToolAsset> {
    return this.service.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update die/tool asset' })
  @ApiParam({ name: 'id' })
  async update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(DieToolAsset)) updateDto: Partial<DieToolAsset>,
  ): Promise<DieToolAsset> {
    return this.service.update(id, updateDto);
  }

  @Post(':id/issue')
  @ApiOperation({ summary: 'Issue a die/tool to a work order or location' })
  @ApiParam({ name: 'id' })
  async issue(
    @Param('id') id: string,
    @Body() body: { workOrder?: string; location?: string },
  ): Promise<DieToolAsset> {
    return this.service.issue(id, body ?? {});
  }

  @Post(':id/return')
  @ApiOperation({ summary: 'Return an issued die/tool, recording cycles used' })
  @ApiParam({ name: 'id' })
  async returnTool(
    @Param('id') id: string,
    @Body() body: { cyclesUsed?: number; location?: string; condition?: string },
  ): Promise<DieToolAsset> {
    return this.service.returnTool(id, body ?? {});
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete die/tool asset' })
  @ApiParam({ name: 'id' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.service.remove(id);
  }
}
