import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SafetyPpeService } from '../services/safety-ppe.service';
import { SafetyPpe } from '../entities/safety-ppe.entity';
import {
  AddPpeItemDto,
  IssuePpeDto,
  LostPpeDto,
  PpeConditionDto,
  ReceivePpeStockDto,
  ReplacePpeDto,
  ReturnPpeDto,
  UpdatePpeItemDto,
} from '../dto/safety-ppe.dto';
import { companyOr } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Safety PPE')
@Controller('hr/safety-ppe')
export class SafetyPpeController {
  constructor(private readonly service: SafetyPpeService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
  ): Promise<SafetyPpe[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType, status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyPpe> {
    return this.service.findOne(id);
  }

  /** Add a catalogue item to the PPE store. */
  @Post('items')
  addItem(@Body() body: AddPpeItemDto): Promise<SafetyPpe> {
    return this.service.addItem(body);
  }

  @Put('items/:id')
  updateItem(@Param('id') id: string, @Body() body: UpdatePpeItemDto): Promise<SafetyPpe> {
    return this.service.updateItem(id, body);
  }

  @Post('items/:id/receive')
  receive(@Param('id') id: string, @Body() body: ReceivePpeStockDto): Promise<SafetyPpe> {
    return this.service.receive(id, body);
  }

  /** Issue PPE to an employee from stock. */
  @Post('issue')
  issue(@Body() body: IssuePpeDto): Promise<SafetyPpe> {
    return this.service.issue(body);
  }

  @Post(':id/return')
  returnIssue(@Param('id') id: string, @Body() body: ReturnPpeDto): Promise<SafetyPpe> {
    return this.service.returnIssue(id, body.condition, body.note);
  }

  @Post(':id/lost')
  lost(@Param('id') id: string, @Body() body: LostPpeDto): Promise<SafetyPpe> {
    return this.service.reportLost(id, body.note);
  }

  @Post(':id/replace')
  replace(@Param('id') id: string, @Body() body: ReplacePpeDto) {
    return this.service.replace(id, body.condition, body.reason);
  }

  @Post(':id/condition')
  condition(@Param('id') id: string, @Body() body: PpeConditionDto): Promise<SafetyPpe> {
    return this.service.recordCondition(id, body.condition, body.note);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
