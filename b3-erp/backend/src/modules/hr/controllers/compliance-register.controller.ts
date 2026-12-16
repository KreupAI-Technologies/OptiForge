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
import { ComplianceRegisterService } from '../services/compliance-register.service';
import { ComplianceRegister } from '../entities/compliance-register.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Compliance Registers')
@Controller('hr/compliance-registers')
export class ComplianceRegisterController {
  constructor(private readonly service: ComplianceRegisterService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('entryType') entryType?: string,
  ): Promise<ComplianceRegister[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), entryType);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<ComplianceRegister> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(ComplianceRegister)) body: Partial<ComplianceRegister> & { companyId: string },
  ): Promise<ComplianceRegister> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ComplianceRegister)) body: Partial<ComplianceRegister>,
  ): Promise<ComplianceRegister> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
