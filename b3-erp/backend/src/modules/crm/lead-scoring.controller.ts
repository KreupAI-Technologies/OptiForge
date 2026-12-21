import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { LeadScoringService } from './services/lead-scoring.service';
import { CrmLeadScoringRule } from './entities/crm-lead-scoring-rule.entity';
import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';

/** Rule-based lead scoring: the company's rules and the leads scored by them. */
@Controller('crm/lead-scoring')
export class LeadScoringController {
  constructor(private readonly service: LeadScoringService) {}

  @Get('rules')
  async rules() {
    const { rules, usingDefaults } = await this.service.effectiveRules();
    return { usingDefaults, rules };
  }

  @Post('rules')
  @HttpCode(HttpStatus.CREATED)
  createRule(@Body(new EntityBodyPipe(CrmLeadScoringRule)) data: Partial<CrmLeadScoringRule>) {
    return this.service.createRule(data);
  }

  @Post('rules/adopt-defaults')
  @HttpCode(HttpStatus.CREATED)
  adoptDefaults() {
    return this.service.adoptDefaults();
  }

  @Put('rules/:id')
  updateRule(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CrmLeadScoringRule)) data: Partial<CrmLeadScoringRule>,
  ) {
    return this.service.updateRule(id, data);
  }

  @Delete('rules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeRule(@Param('id') id: string) {
    return this.service.removeRule(id);
  }

  @Get('leads')
  scoredLeads(@Query('limit') limit?: string) {
    return this.service.scoredLeads(Math.min(200, Math.max(1, Number(limit) || 50)));
  }

  @Post('recalculate')
  @HttpCode(HttpStatus.OK)
  recalculate() {
    return this.service.recalculateAll();
  }
}
