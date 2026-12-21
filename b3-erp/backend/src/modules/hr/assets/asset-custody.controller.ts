import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AllocateAssetDto,
  AssetNoteDto,
  RetireAssetDto,
  ReturnAssetDto,
} from './asset-custody.dto';
import { AssetCustodyService } from './asset-custody.service';

@ApiTags('HR - Asset Custody')
@Controller('hr/asset-items')
export class AssetCustodyController {
  constructor(private readonly service: AssetCustodyService) {}

  @Get(':id/allocations')
  history(@Param('id') id: string) {
    return this.service.history(id);
  }

  @Post(':id/allocate')
  allocate(@Param('id') id: string, @Body() body: AllocateAssetDto) {
    return this.service.allocate(id, body);
  }

  @Post(':id/return')
  return(@Param('id') id: string, @Body() body: ReturnAssetDto) {
    return this.service.return(id, body);
  }

  @Post(':id/repair')
  repair(@Param('id') id: string, @Body() body: AssetNoteDto) {
    return this.service.sendToRepair(id, body?.remarks);
  }

  @Post(':id/repaired')
  repaired(@Param('id') id: string) {
    return this.service.repaired(id);
  }

  @Post(':id/retire')
  retire(@Param('id') id: string, @Body() body: RetireAssetDto) {
    return this.service.retire(id, body.reason);
  }
}
