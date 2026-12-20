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
import { AutomationRunnerService } from '../services/automation-runner.service';
import { AUTOMATION_ACTIONS, AUTOMATION_EVENTS, AUTOMATION_TRIGGERS, CONDITION_OPERATORS } from '../services/automation-engine';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';

// The caller's company; the header only applies to an unscoped system admin.
const company = (header?: string) => companyOr(header, 'default');
@Controller('workflow/automation-rules')
export class AutomationRuleController {
  constructor(
    private readonly automationRuleService: AutomationRuleService,
    private readonly runner: AutomationRunnerService,
  ) {}

  /** What a rule can listen to and do, for the rule form. */
  @Get('catalogue')
  catalogue() {
    return {
      triggers: AUTOMATION_TRIGGERS,
      events: AUTOMATION_EVENTS,
      operators: CONDITION_OPERATORS,
      actions: AUTOMATION_ACTIONS,
    };
  }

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

  @Get(':id/runs')
  async runs(@Headers('x-company-id') companyId: string, @Param('id') id: string, @Query('limit') limit?: string) {
    const rule = await this.automationRuleService.findOne(company(companyId), id);
    return this.runner.history(rule.companyId, rule.id, Number(limit) || 50);
  }

  /** Runs the rule's actions now, without an event (placeholders render empty). */
  @Post(':id/run')
  async run(@Headers('x-company-id') companyId: string, @Param('id') id: string) {
    const rule = await this.automationRuleService.findOne(company(companyId), id);
    const { run, report } = await this.runner.runNow(rule);
    return { rule: await this.automationRuleService.findOne(rule.companyId, rule.id), run, report };
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.automationRuleService.delete(company(companyId), id);
  }
}
