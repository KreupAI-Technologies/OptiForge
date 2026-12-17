import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { PayrollService } from '../services/payroll.service';
import {
  CreatePayrollDto,
  UpdatePayrollDto,
  PayrollResponseDto,
} from '../dto';
import { MarkPayrollPaidDto, PayrollReasonDto, PayrollRemarksDto } from '../dto/payroll-actions.dto';

@ApiTags('HR - Payroll')
@Controller('hr/payrolls')
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new payroll' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Payroll created successfully',
    type: PayrollResponseDto,
  })
  async create(
    @Body() createDto: CreatePayrollDto,
  ): Promise<PayrollResponseDto> {
    return this.payrollService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all payrolls' })
  @ApiQuery({ name: 'month', required: false, description: 'Filter by month' })
  @ApiQuery({ name: 'year', required: false, description: 'Filter by year' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of payrolls',
    type: [PayrollResponseDto],
  })
  async findAll(
    @Query('month') month?: number,
    @Query('year') year?: number,
    @Query('status') status?: string,
  ): Promise<PayrollResponseDto[]> {
    return this.payrollService.findAll({ month, year, status });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get payroll by ID' })
  @ApiParam({ name: 'id', description: 'Payroll ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payroll details',
    type: PayrollResponseDto,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Payroll not found' })
  async findOne(@Param('id') id: string): Promise<PayrollResponseDto> {
    return this.payrollService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update payroll' })
  @ApiParam({ name: 'id', description: 'Payroll ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payroll updated successfully',
    type: PayrollResponseDto,
  })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdatePayrollDto,
  ): Promise<PayrollResponseDto> {
    return this.payrollService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete payroll' })
  @ApiParam({ name: 'id', description: 'Payroll ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'Payroll deleted successfully',
  })
  async remove(@Param('id') id: string): Promise<void> {
    return this.payrollService.remove(id);
  }

  // Special Operations
  @Post(':id/process')
  @ApiOperation({ summary: 'Process payroll and generate salary slips' })
  @ApiParam({ name: 'id', description: 'Payroll ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payroll processed successfully',
  })
  async processPayroll(@Param('id') id: string): Promise<any> {
    return this.payrollService.processPayroll(id);
  }

  @Get(':id/slips')
  @ApiOperation({ summary: 'Salary slips computed for a payroll run' })
  async slips(@Param('id') id: string): Promise<any[]> {
    return this.payrollService.slips(id);
  }

  @Post(':id/verify')
  @ApiOperation({ summary: 'Verify a processed payroll' })
  async verify(@Param('id') id: string, @Body() data: PayrollRemarksDto): Promise<any> {
    return this.payrollService.verify(id, data?.remarks);
  }

  @Post(':id/send-back')
  @ApiOperation({ summary: 'Send a processed or verified payroll back to draft' })
  async sendBack(@Param('id') id: string, @Body() data: PayrollReasonDto): Promise<any> {
    return this.payrollService.sendBack(id, data.reason);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve a verified payroll (not by whoever processed it)' })
  async approve(@Param('id') id: string): Promise<any> {
    return this.payrollService.approvePayroll(id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel a payroll that has not been posted' })
  async cancel(@Param('id') id: string, @Body() data: PayrollReasonDto): Promise<any> {
    return this.payrollService.cancel(id, data.reason);
  }

  @Post(':id/post-to-gl')
  @ApiOperation({ summary: 'Post the salary accrual journal to the general ledger' })
  async postToGL(@Param('id') id: string): Promise<any> {
    return this.payrollService.postToGL(id);
  }

  @Post(':id/mark-as-paid')
  @ApiOperation({ summary: 'Record the salary payment (posts the bank journal)' })
  async markAsPaid(@Param('id') id: string, @Body() data: MarkPayrollPaidDto): Promise<any> {
    return this.payrollService.markAsPaid(id, data.paymentRef, data.bankTransactionId);
  }

  @Post(':id/settle-recoveries')
  @ApiOperation({ summary: 'Settle again the loan, advance and bonus records of a paid payroll' })
  async settleRecoveries(@Param('id') id: string): Promise<any> {
    return this.payrollService.settleRecoveries(id);
  }

  @Get(':id/pay-advice')
  @ApiOperation({ summary: 'Generate pay advice' })
  @ApiParam({ name: 'id', description: 'Payroll ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Pay advice generated successfully',
  })
  async generatePayAdvice(@Param('id') id: string): Promise<any> {
    return this.payrollService.generatePayAdvice(id);
  }
}
