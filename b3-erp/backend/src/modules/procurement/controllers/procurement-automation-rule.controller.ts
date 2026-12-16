import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ProcurementAutomationSettings } from '../entities/procurement-automation-settings.entity';
import { UpdateProcurementAutomationSettingsDto } from '../dto/procurement-automation-settings.dto';
import { ProcurementAutomationSettingsService } from '../services/procurement-automation-settings.service';
import { ProcurementAutomationRule } from '../entities/procurement-automation-rule.entity';
import { ProcurementAutomationRuleService } from '../services/procurement-automation-rule.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('procurement/automation-rules')
export class ProcurementAutomationRuleController {
  constructor(
    private readonly service: ProcurementAutomationRuleService,
    private readonly settings: ProcurementAutomationSettingsService,
  ) {}

  /** The company's automation configuration (defaults until saved). */
  @Get('settings')
  getSettings(
    @Headers('x-company-id') companyId: string,
  ): Promise<ProcurementAutomationSettings> {
    return this.settings.get(companyId);
  }

  @Put('settings')
  updateSettings(
    @Headers('x-company-id') companyId: string,
    @Body() body: UpdateProcurementAutomationSettingsDto,
  ): Promise<ProcurementAutomationSettings> {
    return this.settings.update(companyId, body);
  }

  @Post('settings/reset')
  resetSettings(
    @Headers('x-company-id') companyId: string,
  ): Promise<ProcurementAutomationSettings> {
    return this.settings.reset(companyId);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(ProcurementAutomationRule)) data: Partial<ProcurementAutomationRule>,
  ): Promise<ProcurementAutomationRule> {
    return this.service.create(companyId, data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('trigger') trigger?: string,
    @Query('isActive') isActive?: string,
  ): Promise<ProcurementAutomationRule[]> {
    return this.service.findAll(companyId, {
      trigger,
      isActive:
        isActive === undefined ? undefined : isActive === 'true',
    });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<ProcurementAutomationRule> {
    return this.service.findOne(companyId, id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProcurementAutomationRule)) data: Partial<ProcurementAutomationRule>,
  ): Promise<ProcurementAutomationRule> {
    return this.service.update(companyId, id, data);
  }

  @Post(':id/toggle')
  toggle(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<ProcurementAutomationRule> {
    return this.service.toggle(companyId, id);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.service.delete(companyId, id);
  }
}
