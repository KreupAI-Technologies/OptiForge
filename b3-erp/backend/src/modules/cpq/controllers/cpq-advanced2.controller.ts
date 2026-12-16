import { Body, Controller, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import {
  CPQGuidedSellingQuestion,
  CPQMarginGuardrail,
} from '../entities/cpq-advanced2.entity';
import {
  CPQGuidedSellingQuestionService,
  CPQMarginGuardrailService,
} from '../services/cpq-advanced2.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
// Guided-selling tab of cpq/advanced-features.
@Controller('cpq/advanced/guided-selling')
export class CPQGuidedSellingQuestionController {
  constructor(
    private readonly guidedSellingService: CPQGuidedSellingQuestionService,
  ) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
  ): Promise<CPQGuidedSellingQuestion[]> {
    return this.guidedSellingService.findAll(companyId);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(CPQGuidedSellingQuestion)) data: Partial<CPQGuidedSellingQuestion>,
  ): Promise<CPQGuidedSellingQuestion> {
    return this.guidedSellingService.create(companyId, data);
  }
}

// Margin-guardrails tab of cpq/advanced-features.
@Controller('cpq/advanced/margin-guardrails')
export class CPQMarginGuardrailController {
  constructor(
    private readonly marginGuardrailService: CPQMarginGuardrailService,
  ) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
  ): Promise<CPQMarginGuardrail[]> {
    return this.marginGuardrailService.findAll(companyId);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(CPQMarginGuardrail)) data: Partial<CPQMarginGuardrail>,
  ): Promise<CPQMarginGuardrail> {
    return this.marginGuardrailService.create(companyId, data);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CPQMarginGuardrail)) data: Partial<CPQMarginGuardrail>,
  ): Promise<CPQMarginGuardrail> {
    return this.marginGuardrailService.update(companyId, id, data);
  }
}
