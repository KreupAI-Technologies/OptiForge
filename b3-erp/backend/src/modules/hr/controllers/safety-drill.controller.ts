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
import { SafetyDrillService } from '../services/safety-drill.service';
import { SafetyDrill } from '../entities/safety-drill.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Safety Emergency')
@Controller('hr/safety-drills')
export class SafetyDrillController {
  constructor(private readonly service: SafetyDrillService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
  ): Promise<SafetyDrill[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyDrill> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(SafetyDrill)) body: Partial<SafetyDrill> & { companyId: string },
  ): Promise<SafetyDrill> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SafetyDrill)) body: Partial<SafetyDrill>,
  ): Promise<SafetyDrill> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
