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
import { QuoteTemplateService } from './services/quote-template.service';
import { QuoteTemplate } from './entities/quote-template.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/quote-templates')
export class QuoteTemplateController {
  constructor(private readonly service: QuoteTemplateService) {}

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
  create(@Body(new EntityBodyPipe(QuoteTemplate)) data: Partial<QuoteTemplate>) {
    return this.service.create(data);
  }

  /** Count a use of the template (a quote is being started from it). */
  @Post(':id/use')
  @HttpCode(HttpStatus.OK)
  use(@Param('id') id: string) {
    return this.service.recordUse(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(QuoteTemplate)) data: Partial<QuoteTemplate>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
