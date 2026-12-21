import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { LeaveEncashment } from '../entities/leave-encashment.entity';
import { LeaveEncashmentRule } from '../entities/leave-encashment-rule.entity';
import { EncashableLeave, LeaveEncashmentService } from '../services/leave-encashment.service';
import { EncashmentRequestDto, ProcessEncashmentDto } from '../dto/leave-encashment.dto';
import { ReasonDto } from '../expenses/expense.dto';

/** Leave encashment requests and their approval workflow (tenant-filtered). */
@ApiTags('HR - LeaveEncashment')
@Controller('hr/leave-encashments')
export class LeaveEncashmentController {
  constructor(private readonly service: LeaveEncashmentService) {}

  @Get()
  findAll(@Query('status') status?: string): Promise<LeaveEncashment[]> {
    return this.service.findAll(status);
  }

  @Get('encashable')
  @ApiOperation({ summary: 'Leave types an employee can encash now, with free days and day rate' })
  encashable(@Query('employeeId', ParseUUIDPipe) employeeId: string): Promise<EncashableLeave[]> {
    return this.service.encashable(employeeId);
  }

  @Get('rules')
  @ApiOperation({ summary: 'Encashment approval rules' })
  rules(): Promise<LeaveEncashmentRule[]> {
    return this.service.listRules();
  }

  @Post('rules')
  createRule(@Body(new EntityBodyPipe(LeaveEncashmentRule)) body: Partial<LeaveEncashmentRule>) {
    return this.service.saveRule(null, body);
  }

  @Put('rules/:id')
  updateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(LeaveEncashmentRule)) body: Partial<LeaveEncashmentRule>,
  ) {
    return this.service.saveRule(id, body);
  }

  @Delete('rules/:id')
  async removeRule(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    await this.service.removeRule(id);
    return { success: true };
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<LeaveEncashment> {
    return this.service.findOne(id);
  }

  @Get(':id/approval-plan')
  @ApiOperation({ summary: 'Approval levels this request needs and how many are done' })
  plan(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.approvalPlan(id);
  }

  @Post()
  @ApiOperation({
    summary: 'Raise a request (submitted unless status is draft); days, rate and amount computed',
  })
  create(@Body() body: EncashmentRequestDto): Promise<LeaveEncashment> {
    return this.service.create(body ?? {});
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edit a draft or rejected request' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: EncashmentRequestDto,
  ): Promise<LeaveEncashment> {
    return this.service.update(id, body ?? {});
  }

  @Post(':id/submit')
  submit(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.submit(id);
  }

  @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() body: ReasonDto) {
    return this.service.reject(id, body.reason);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id);
  }

  @Post(':id/process')
  @ApiOperation({ summary: 'Record the payout of an approved request' })
  process(@Param('id', ParseUUIDPipe) id: string, @Body() body: ProcessEncashmentDto) {
    return this.service.process(id, body);
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
