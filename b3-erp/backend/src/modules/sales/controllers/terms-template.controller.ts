import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { TermsTemplateService } from '../services/terms-template.service';
import { TermsTemplate } from '../entities/terms-template.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('sales/settings/terms')
export class TermsTemplateController {
  constructor(private readonly service: TermsTemplateService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(TermsTemplate)) data: Partial<TermsTemplate>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body(new EntityBodyPipe(TermsTemplate)) data: Partial<TermsTemplate>) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
