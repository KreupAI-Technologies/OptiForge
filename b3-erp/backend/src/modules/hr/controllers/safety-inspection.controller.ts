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
import { SafetyInspectionService } from '../services/safety-inspection.service';
import { SafetyInspection } from '../entities/safety-inspection.entity';

import {
  CancelInspectionDto,
  CompleteInspectionDto,
  ResolveFindingDto,
  ScheduleInspectionDto,
  VerifyFindingDto,
} from '../dto/safety-inspection.dto';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Safety Inspections')
@Controller('hr/safety-inspections')
export class SafetyInspectionController {
  constructor(private readonly service: SafetyInspectionService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
  ): Promise<SafetyInspection[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType, status);
  }

  @Post('schedule')
  schedule(@Body() body: ScheduleInspectionDto): Promise<SafetyInspection> {
    return this.service.schedule(body);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @Body() body: CompleteInspectionDto) {
    return this.service.complete(id, body);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() body: CancelInspectionDto): Promise<SafetyInspection> {
    return this.service.cancel(id, body.reason);
  }

  @Post(':id/resolve')
  resolve(@Param('id') id: string, @Body() body: ResolveFindingDto): Promise<SafetyInspection> {
    return this.service.resolveFinding(id, body.correction);
  }

  @Post(':id/verify')
  verify(@Param('id') id: string, @Body() body: VerifyFindingDto): Promise<SafetyInspection> {
    return this.service.verifyFinding(id, body.accepted, body.note);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyInspection> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(SafetyInspection)) body: Partial<SafetyInspection> & { companyId: string },
  ): Promise<SafetyInspection> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SafetyInspection)) body: Partial<SafetyInspection>,
  ): Promise<SafetyInspection> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
