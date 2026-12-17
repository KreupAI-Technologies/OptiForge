import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CancelServiceInvoiceDto,
  LegacyPaymentDto,
  ContractInvoiceDto,
  CreateServiceInvoiceDto,
  InvoicePricingDto,
  UpdateServiceInvoiceDto,
} from '../dto/service-billing.dto';
import { ServiceBillingService } from './service-billing.service';

/**
 * Service billing: invoices from field visits, contract instalments or by
 * hand, posted to Finance as draft sales invoices. The acting user always
 * comes from the session.
 */
@Controller('after-sales/billing')
export class ServiceBillingController {
  constructor(private readonly service: ServiceBillingService) {}

  @Get('pending')
  pending() {
    return this.service.pending();
  }

  @Get('statistics')
  statistics() {
    return this.service.statistics();
  }

  @Post('invoices')
  create(@Body() body: CreateServiceInvoiceDto) {
    return this.service.create(body);
  }

  @Post('invoices/from-field-job/:jobId')
  fromFieldJob(@Param('jobId') jobId: string, @Body() body: InvoicePricingDto) {
    return this.service.createFromFieldJob(jobId, body);
  }

  @Post('invoices/from-contract/:contractId')
  fromContract(@Param('contractId') contractId: string, @Body() body: ContractInvoiceDto) {
    return this.service.createFromContract(contractId, body);
  }

  /** Refresh payment status from Finance for every posted invoice. */
  @Post('invoices/sync')
  syncAll() {
    return this.service.sync();
  }

  @Get('invoices')
  findAll(
    @Query('status') status?: string,
    @Query('invoiceType') invoiceType?: string,
    @Query('customerId') customerId?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAll({ status, invoiceType, customerId, search });
  }

  @Get('invoices/:id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch('invoices/:id')
  update(@Param('id') id: string, @Body() body: UpdateServiceInvoiceDto) {
    return this.service.update(id, body);
  }

  @Post('invoices/:id/post')
  post(@Param('id') id: string) {
    return this.service.post(id);
  }

  @Post('invoices/:id/sync')
  sync(@Param('id') id: string) {
    return this.service.sync(id);
  }

  /** Payments on an invoice sent before Finance existed (no Finance invoice behind it). */
  @Post('invoices/:id/legacy-payment')
  legacyPayment(@Param('id') id: string, @Body() body: LegacyPaymentDto) {
    return this.service.recordLegacyPayment(id, body);
  }

  @Post('invoices/:id/cancel')
  cancel(@Param('id') id: string, @Body() body: CancelServiceInvoiceDto) {
    return this.service.cancel(id, body.reason);
  }
}
