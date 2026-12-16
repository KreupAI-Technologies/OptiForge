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
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { InvoiceService } from '../services/invoice.service';
import {
  CreateInvoiceDto,
  UpdateInvoiceDto,
  InvoiceResponseDto,
  SendInvoiceDto,
  VoidInvoiceDto,
} from '../dto';
import { InvoiceType } from '../entities/invoice.entity';

@ApiTags('Finance - Invoice')
@Controller('finance/invoices')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new invoice' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Invoice created successfully',
    type: InvoiceResponseDto,
  })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Invalid input' })
  async create(@Body() createDto: CreateInvoiceDto): Promise<InvoiceResponseDto> {
    return this.invoiceService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all invoices' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status' })
  @ApiQuery({ name: 'invoiceType', required: false, description: 'Filter by invoice type' })
  @ApiQuery({ name: 'partyId', required: false, description: 'Filter by party' })
  @ApiQuery({ name: 'startDate', required: false, description: 'Start date (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, description: 'End date (YYYY-MM-DD)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of invoices',
    type: [InvoiceResponseDto],
  })
  async findAll(
    @Query('status') status?: string,
    @Query('invoiceType') invoiceType?: string,
    @Query('partyId') partyId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<InvoiceResponseDto[]> {
    return this.invoiceService.findAll({
      status,
      invoiceType,
      partyId,
      startDate,
      endDate,
    });
  }

  @Get('overdue')
  @ApiOperation({ summary: 'Posted invoices still owed after their due date' })
  @ApiQuery({ name: 'invoiceType', required: false })
  async getOverdue(@Query('invoiceType') invoiceType?: string): Promise<InvoiceResponseDto[]> {
    return this.invoiceService.getOverdue(invoiceType);
  }

  @Get('aging-report')
  @ApiOperation({ summary: 'Amounts owed on posted invoices by days past due, per party' })
  @ApiQuery({ name: 'invoiceType', required: false, description: 'Default Sales Invoice' })
  @ApiQuery({ name: 'asOfDate', required: false, description: 'YYYY-MM-DD, default today' })
  async getAgingReport(
    @Query('invoiceType') invoiceType?: string,
    @Query('asOfDate') asOfDate?: string,
  ) {
    return this.invoiceService.getAgingReport(
      (invoiceType as InvoiceType) || InvoiceType.SALES_INVOICE,
      asOfDate,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get invoice by ID' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice details',
    type: InvoiceResponseDto,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Invoice not found' })
  async findOne(@Param('id') id: string): Promise<InvoiceResponseDto> {
    return this.invoiceService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice updated successfully',
    type: InvoiceResponseDto,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Invoice not found' })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Cannot update posted invoice' })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateInvoiceDto,
  ): Promise<InvoiceResponseDto> {
    return this.invoiceService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'Invoice deleted successfully',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Invoice not found' })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Cannot delete posted invoice' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.invoiceService.remove(id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice submitted successfully',
    type: InvoiceResponseDto,
  })
  async submit(@Param('id') id: string): Promise<InvoiceResponseDto> {
    return this.invoiceService.submit(id);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice approved successfully',
    type: InvoiceResponseDto,
  })
  async approve(@Param('id') id: string): Promise<InvoiceResponseDto> {
    return this.invoiceService.approve(id);
  }

  @Post(':id/post')
  @ApiOperation({ summary: 'Post invoice to general ledger' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice posted successfully',
    type: InvoiceResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invoice not approved or already posted',
  })
  async post(@Param('id') id: string): Promise<InvoiceResponseDto> {
    return this.invoiceService.postToGL(id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice cancelled successfully',
    type: InvoiceResponseDto,
  })
  async cancel(@Param('id') id: string): Promise<InvoiceResponseDto> {
    return this.invoiceService.cancel(id);
  }

  @Get(':id/payments')
  @ApiOperation({ summary: 'Receipts or payments allocated to this invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async payments(@Param('id') id: string) {
    return this.invoiceService.payments(id);
  }

  @Post(':id/send')
  @ApiOperation({ summary: 'Email a posted invoice to the customer' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async send(@Param('id') id: string, @Body() body: SendInvoiceDto) {
    return this.invoiceService.send(id, body);
  }

  @Post(':id/void')
  @ApiOperation({
    summary: 'Void an invoice: cancel if unposted, else post a full credit/debit note against it',
  })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async void(@Param('id') id: string, @Body() body: VoidInvoiceDto): Promise<InvoiceResponseDto> {
    return this.invoiceService.void(id, body.reason);
  }

  @Get('party/:partyId/outstanding')
  @ApiOperation({ summary: 'Get outstanding balance for a party' })
  @ApiParam({ name: 'partyId', description: 'Party ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Outstanding balance',
  })
  async getOutstandingBalance(@Param('partyId') partyId: string): Promise<any> {
    return this.invoiceService.getOutstandingBalance(partyId);
  }
}
