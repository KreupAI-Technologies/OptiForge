import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AutomationRule } from '../entities/automation-rule.entity';
import { AutomationRuleService } from '../services/automation-rule.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';

// The caller's company; the header only applies to an unscoped system admin.
const company = (header?: string) => companyOr(header, 'default');
@Controller('workflow/automation-rules')
export class AutomationRuleController {
  constructor(private readonly automationRuleService: AutomationRuleService) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(AutomationRule)) data: Partial<AutomationRule>,
  ): Promise<AutomationRule> {
    return this.automationRuleService.create(company(companyId), data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
  ): Promise<AutomationRule[]> {
    return this.automationRuleService.findAll(company(companyId), { status, category });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<AutomationRule> {
    return this.automationRuleService.findOne(company(companyId), id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(AutomationRule)) data: Partial<AutomationRule>,
  ): Promise<AutomationRule> {
    return this.automationRuleService.update(company(companyId), id, data);
  }

  @Post(':id/run')
  run(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ) {
    return this.automationRuleService.run(company(companyId), id);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.automationRuleService.delete(company(companyId), id);
  }
}
