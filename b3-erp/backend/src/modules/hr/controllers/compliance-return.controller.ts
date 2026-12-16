import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ComplianceReturnService } from '../services/compliance-return.service';
import { ComplianceReturn } from '../entities/compliance-return.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
/** Set only by the /hr/compliance workflow actions (file a return, act on a violation, complete an audit). */
const WORKFLOW_OWNED = ['status', 'filingDate'];

@ApiTags('HR - Compliance Returns')
@Controller('hr/compliance-returns')
export class ComplianceReturnController {
  constructor(private readonly service: ComplianceReturnService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('returnType') returnType?: string,
  ): Promise<ComplianceReturn[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), returnType);
  }

  @Get('summary')
  summary(
    @Query('companyId') companyId: string,
    @Query('returnType') returnType?: string,
  ) {
    return this.service.summary(companyOr(companyId, 'company-1'), returnType);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<ComplianceReturn> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(ComplianceReturn)) body: Partial<ComplianceReturn> & { companyId: string },
  ): Promise<ComplianceReturn> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ComplianceReturn, { deny: WORKFLOW_OWNED })) body: Partial<ComplianceReturn>,
  ): Promise<ComplianceReturn> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
