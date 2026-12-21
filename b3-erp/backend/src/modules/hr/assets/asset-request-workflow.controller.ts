import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateAssetRequestDto,
  FulfilRequestDto,
  RejectRequestDto,
  RequestDecisionDto,
} from './asset-custody.dto';
import { AssetRequestWorkflowService } from './asset-request-workflow.service';

@ApiTags('HR - Asset Requests Workflow')
@Controller('hr/asset-request-workflow')
export class AssetRequestWorkflowController {
  constructor(private readonly service: AssetRequestWorkflowService) {}

  @Post()
  create(@Body() body: CreateAssetRequestDto) {
    return this.service.create(body);
  }

  @Get(':id/allocations')
  allocated(@Param('id') id: string) {
    return this.service.allocated(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() body: RequestDecisionDto) {
    return this.service.approve(id, body.remarks);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: RejectRequestDto) {
    return this.service.reject(id, body.reason);
  }

  @Post(':id/fulfil')
  fulfil(@Param('id') id: string, @Body() body: FulfilRequestDto) {
    return this.service.fulfil(id, body);
  }
}
