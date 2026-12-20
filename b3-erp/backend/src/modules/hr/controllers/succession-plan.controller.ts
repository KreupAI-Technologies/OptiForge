import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SuccessionPlanService } from '../services/succession-plan.service';
import { SuccessionPlan } from '../entities/succession-plan.entity';
import { TalentAssessmentDto } from '../dto/talent-assessment.dto';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Succession Plans')
@Controller('hr/succession-plans')
export class SuccessionPlanController {
  constructor(private readonly service: SuccessionPlanService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
  ): Promise<SuccessionPlan[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType);
  }

  /** Computed reports — must be declared before the ':id' route. */
  @Get('analytics')
  analytics(@Query('companyId') companyId: string) {
    return this.service.analytics(companyOr(companyId, 'company-1'));
  }

  @Get('coverage')
  coverage(@Query('companyId') companyId: string) {
    return this.service.coverage(companyOr(companyId, 'company-1'));
  }

  @Get('talent')
  talent(@Query('companyId') companyId: string) {
    return this.service.talent(companyOr(companyId, 'company-1'));
  }

  @Post('talent')
  assessTalent(@Body() body: TalentAssessmentDto) {
    return this.service.assessTalent(companyOr(undefined, 'company-1'), body);
  }

  @Get('positions')
  positions(@Query('companyId') companyId: string) {
    return this.service.positions(companyOr(companyId, 'company-1'));
  }

  @Get('bench-strength')
  benchStrength(@Query('companyId') companyId: string) {
    return this.service.benchStrength(companyOr(companyId, 'company-1'));
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SuccessionPlan> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(SuccessionPlan)) body: Partial<SuccessionPlan> & { companyId: string; recordType: string },
  ): Promise<SuccessionPlan> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
      recordType: body.recordType || 'plan',
    });
  }

  @Patch(':id/plan')
  patchPlan(@Param('id') id: string, @Body() body: Record<string, any>) {
    return this.service.patchPlan(id, body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SuccessionPlan)) body: Partial<SuccessionPlan>,
  ): Promise<SuccessionPlan> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
