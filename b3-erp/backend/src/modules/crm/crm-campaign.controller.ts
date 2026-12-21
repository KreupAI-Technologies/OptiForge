import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CrmCampaignService } from './services/crm-campaign.service';
import { CrmCampaign } from './entities/crm-campaign.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/marketing-campaigns')
export class CrmCampaignController {
  constructor(private readonly service: CrmCampaignService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  /** Leads, conversions and value attributed to the campaign. */
  @Get(':id/performance')
  performance(@Param('id') id: string) {
    return this.service.performance(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(CrmCampaign)) data: Partial<CrmCampaign>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CrmCampaign)) data: Partial<CrmCampaign>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
