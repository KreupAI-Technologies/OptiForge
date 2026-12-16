import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SafetyHazardService } from '../services/safety-hazard.service';
import { SafetyHazard } from '../entities/safety-hazard.entity';
import {
  AddControlDto,
  AssessRiskDto,
  CloseHazardDto,
  IdentifyHazardDto,
  ImplementControlDto,
  ResidualRiskDto,
} from '../dto/safety-risk.dto';
import { companyOr } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Safety Risk')
@Controller('hr/safety-hazards')
export class SafetyHazardController {
  constructor(private readonly service: SafetyHazardService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
  ): Promise<SafetyHazard[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType, status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyHazard> {
    return this.service.findOne(id);
  }

  @Post()
  identify(@Body() body: IdentifyHazardDto): Promise<SafetyHazard> {
    return this.service.identify(body);
  }

  @Post(':id/assess')
  assess(@Param('id') id: string, @Body() body: AssessRiskDto): Promise<SafetyHazard> {
    return this.service.assess(id, body);
  }

  @Post(':id/controls')
  addControl(@Param('id') id: string, @Body() body: AddControlDto): Promise<SafetyHazard> {
    return this.service.addControl(id, body);
  }

  @Post(':id/controls/:index/implement')
  implement(
    @Param('id') id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() body: ImplementControlDto,
  ): Promise<SafetyHazard> {
    return this.service.implementControl(id, index, body?.note);
  }

  @Post(':id/residual')
  residual(@Param('id') id: string, @Body() body: ResidualRiskDto): Promise<SafetyHazard> {
    return this.service.residual(id, body);
  }

  @Post(':id/close')
  close(@Param('id') id: string, @Body() body: CloseHazardDto): Promise<SafetyHazard> {
    return this.service.close(id, body.note);
  }

  @Post(':id/reopen')
  reopen(@Param('id') id: string, @Body() body: CloseHazardDto): Promise<SafetyHazard> {
    return this.service.reopen(id, body.note);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
