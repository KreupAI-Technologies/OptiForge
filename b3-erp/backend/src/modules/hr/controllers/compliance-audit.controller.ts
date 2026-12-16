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
import { ComplianceAuditService } from '../services/compliance-audit.service';
import { ComplianceAudit } from '../entities/compliance-audit.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
/** Set only by the /hr/compliance workflow actions (file a return, act on a violation, complete an audit). */
const WORKFLOW_OWNED = ['completedDate'];

@ApiTags('HR - Compliance Audits')
@Controller('hr/compliance-audits')
export class ComplianceAuditController {
  constructor(private readonly service: ComplianceAuditService) {}

  @Get()
  findAll(@Query('companyId') companyId: string): Promise<ComplianceAudit[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'));
  }

  @Get('summary')
  summary(@Query('companyId') companyId: string) {
    return this.service.summary(companyOr(companyId, 'company-1'));
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<ComplianceAudit> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(ComplianceAudit)) body: Partial<ComplianceAudit> & { companyId: string },
  ): Promise<ComplianceAudit> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ComplianceAudit, { deny: WORKFLOW_OWNED })) body: Partial<ComplianceAudit>,
  ): Promise<ComplianceAudit> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
