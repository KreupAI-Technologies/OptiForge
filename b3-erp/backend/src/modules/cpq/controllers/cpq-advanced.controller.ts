import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CPQApprovalMatrixRule,
  CPQPricingVersion,
} from '../entities/cpq-advanced.entity';
import {
  CPQApprovalMatrixService,
  CPQPricingVersionService,
} from '../services/cpq-advanced.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
// Pricing version-control tab of cpq/advanced-features.
@Controller('cpq/advanced/pricing-versions')
export class CPQPricingVersionController {
  constructor(
    private readonly pricingVersionService: CPQPricingVersionService,
  ) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
  ): Promise<CPQPricingVersion[]> {
    return this.pricingVersionService.findAll(companyId);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(CPQPricingVersion)) data: Partial<CPQPricingVersion>,
  ): Promise<CPQPricingVersion> {
    return this.pricingVersionService.create(companyId, data);
  }

  @Post(':id/activate')
  activate(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<CPQPricingVersion> {
    return this.pricingVersionService.activate(companyId, id);
  }

  @Post(':id/archive')
  archive(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<CPQPricingVersion> {
    return this.pricingVersionService.archive(companyId, id);
  }
}

// Approval-matrix tab of cpq/advanced-features.
@Controller('cpq/advanced/approval-matrix')
export class CPQApprovalMatrixController {
  constructor(
    private readonly approvalMatrixService: CPQApprovalMatrixService,
  ) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
  ): Promise<CPQApprovalMatrixRule[]> {
    return this.approvalMatrixService.findAll(companyId);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(CPQApprovalMatrixRule)) data: Partial<CPQApprovalMatrixRule>,
  ): Promise<CPQApprovalMatrixRule> {
    return this.approvalMatrixService.create(companyId, data);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CPQApprovalMatrixRule)) data: Partial<CPQApprovalMatrixRule>,
  ): Promise<CPQApprovalMatrixRule> {
    return this.approvalMatrixService.update(companyId, id, data);
  }

  @Delete(':id')
  remove(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.approvalMatrixService.remove(companyId, id);
  }
}
