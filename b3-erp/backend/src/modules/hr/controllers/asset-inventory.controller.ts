import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AssetInventoryService } from '../services/asset-inventory.service';
import { AssetInventory } from '../entities/asset-inventory.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Asset Inventory')
@Controller('hr/asset-inventory')
export class AssetInventoryController {
  constructor(private readonly service: AssetInventoryService) {}

  @Get()
  findAll(@Query('companyId') companyId: string): Promise<AssetInventory[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'));
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<AssetInventory> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(AssetInventory)) body: Partial<AssetInventory> & { companyId: string },
  ): Promise<AssetInventory> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(AssetInventory)) body: Partial<AssetInventory>,
  ): Promise<AssetInventory> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
