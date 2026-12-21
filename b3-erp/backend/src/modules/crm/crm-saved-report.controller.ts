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
import { CrmSavedReportService } from './services/crm-saved-report.service';
import { CrmSavedReport } from './entities/crm-saved-report.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
import { PreviewReportDto } from './dto/saved-report.dto';

@Controller('crm/saved-reports')
export class CrmSavedReportController {
  constructor(private readonly service: CrmSavedReportService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() body: PreviewReportDto) {
    return this.service.preview(body.definition);
  }

  @Post(':id/run')
  @HttpCode(HttpStatus.OK)
  run(@Param('id') id: string) {
    return this.service.run(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(CrmSavedReport)) data: Partial<CrmSavedReport>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CrmSavedReport)) data: Partial<CrmSavedReport>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
