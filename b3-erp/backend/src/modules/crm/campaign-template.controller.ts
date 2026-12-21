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
import { CampaignTemplateService } from './services/campaign-template.service';
import { CampaignTemplate } from './entities/campaign-template.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/campaign-templates')
export class CampaignTemplateController {
  constructor(private readonly service: CampaignTemplateService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(CampaignTemplate)) data: Partial<CampaignTemplate>) {
    return this.service.create(data);
  }

  /** Start a draft email campaign from this template. */
  @Post(':id/use')
  @HttpCode(HttpStatus.CREATED)
  use(@Param('id') id: string) {
    return this.service.use(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CampaignTemplate)) data: Partial<CampaignTemplate>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
