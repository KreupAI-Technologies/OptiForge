import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SafetyDrillService } from '../services/safety-drill.service';
import { SafetyDrill } from '../entities/safety-drill.entity';
import {
  CompleteDrillDto,
  ContactDto,
  NoteDto,
  PlanDto,
  ReasonDto,
  ReviewPlanDto,
  ScheduleDrillDto,
} from '../dto/safety-emergency.dto';
import { companyOr } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Safety Emergency')
@Controller('hr/safety-drills')
export class SafetyDrillController {
  constructor(private readonly service: SafetyDrillService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
  ): Promise<SafetyDrill[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType, status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyDrill> {
    return this.service.findOne(id);
  }

  @Post('drills')
  schedule(@Body() body: ScheduleDrillDto): Promise<SafetyDrill> {
    return this.service.scheduleDrill(body);
  }

  @Post('drills/:id/complete')
  complete(@Param('id') id: string, @Body() body: CompleteDrillDto): Promise<SafetyDrill> {
    return this.service.completeDrill(id, body);
  }

  @Post('drills/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: ReasonDto): Promise<SafetyDrill> {
    return this.service.cancelDrill(id, body.reason);
  }

  @Post('drills/:id/observations/:index/close')
  closeObservation(
    @Param('id') id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() body: NoteDto,
  ): Promise<SafetyDrill> {
    return this.service.closeObservation(id, index, body?.note);
  }

  @Post('plans')
  createPlan(@Body() body: PlanDto): Promise<SafetyDrill> {
    return this.service.createPlan(body);
  }

  @Put('plans/:id')
  updatePlan(@Param('id') id: string, @Body() body: PlanDto): Promise<SafetyDrill> {
    return this.service.updatePlan(id, body);
  }

  @Post('plans/:id/approve')
  approvePlan(@Param('id') id: string): Promise<SafetyDrill> {
    return this.service.approvePlan(id);
  }

  @Post('plans/:id/review')
  reviewPlan(@Param('id') id: string, @Body() body: ReviewPlanDto): Promise<SafetyDrill> {
    return this.service.reviewPlan(id, body.note);
  }

  @Post('plans/:id/acknowledge')
  acknowledgePlan(@Param('id') id: string): Promise<SafetyDrill> {
    return this.service.acknowledgePlan(id);
  }

  @Post('plans/:id/retire')
  retirePlan(@Param('id') id: string, @Body() body: ReasonDto): Promise<SafetyDrill> {
    return this.service.retirePlan(id, body.reason);
  }

  @Post('contacts')
  addContact(@Body() body: ContactDto): Promise<SafetyDrill> {
    return this.service.addContact(body);
  }

  @Put('contacts/:id')
  updateContact(@Param('id') id: string, @Body() body: ContactDto): Promise<SafetyDrill> {
    return this.service.updateContact(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
