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
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { RFQService } from '../services/rfq.service';
import {
  AwardRFQDto,
  CancelRFQDto,
  ConvertRFQToPODto,
  CreateRFQDto,
  EvaluateRFQQuoteDto,
  RecordRFQQuoteDto,
  RFQListQueryDto,
  RFQVendorInputDto,
  UpdateRFQDto,
} from '../dto';

@ApiTags('Procurement - RFQs')
@Controller('procurement/rfqs')
export class RFQController {
  constructor(private readonly rfqService: RFQService) {}

  @Post()
  @ApiOperation({ summary: 'Create a draft RFQ' })
  create(@Body() dto: CreateRFQDto) {
    return this.rfqService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List RFQs' })
  findAll(@Query() filters: RFQListQueryDto) {
    return this.rfqService.findAll(filters);
  }

  @Get('stats')
  @ApiOperation({ summary: 'RFQ counts by stage' })
  stats() {
    return this.rfqService.stats();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get RFQ with its vendor quotes' })
  findOne(@Param('id') id: string) {
    return this.rfqService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a draft RFQ' })
  update(@Param('id') id: string, @Body() dto: UpdateRFQDto) {
    return this.rfqService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a draft RFQ' })
  remove(@Param('id') id: string): Promise<void> {
    return this.rfqService.remove(id);
  }

  @Post(':id/send')
  @ApiOperation({ summary: 'Send RFQ to the invited vendors' })
  sendToVendors(@Param('id') id: string) {
    return this.rfqService.sendToVendors(id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel an RFQ' })
  cancel(@Param('id') id: string, @Body() dto: CancelRFQDto) {
    return this.rfqService.cancel(id, dto.reason);
  }

  @Post(':id/vendors')
  @ApiOperation({ summary: 'Invite another vendor' })
  addVendor(@Param('id') id: string, @Body() dto: RFQVendorInputDto) {
    return this.rfqService.addVendor(id, dto);
  }

  @Delete(':id/vendors/:vendorId')
  @ApiOperation({ summary: 'Remove an invited vendor who has not quoted' })
  removeVendor(@Param('id') id: string, @Param('vendorId') vendorId: string) {
    return this.rfqService.removeVendor(id, vendorId);
  }

  @Post(':id/quotes')
  @ApiOperation({ summary: 'Record the quote a vendor sent back' })
  recordQuote(@Param('id') id: string, @Body() dto: RecordRFQQuoteDto) {
    return this.rfqService.recordQuote(id, dto);
  }

  @Post(':id/quotes/:quoteId/evaluate')
  @ApiOperation({ summary: 'Score a vendor quote' })
  evaluateQuote(
    @Param('id') id: string,
    @Param('quoteId') quoteId: string,
    @Body() dto: EvaluateRFQQuoteDto,
  ) {
    return this.rfqService.evaluateQuote(id, quoteId, dto);
  }

  @Get(':id/compare')
  @ApiOperation({ summary: 'Compare vendor quotations line by line' })
  compareQuotations(@Param('id') id: string) {
    return this.rfqService.compareQuotations(id);
  }

  @Post(':id/award')
  @ApiOperation({ summary: 'Award RFQ to a vendor (rejects the other quotes)' })
  awardRFQ(@Param('id') id: string, @Body() dto: AwardRFQDto) {
    return this.rfqService.awardRFQ(id, dto);
  }

  @Post(':id/convert-to-po')
  @ApiOperation({ summary: 'Create a purchase order from the awarded quote' })
  convertToPO(@Param('id') id: string, @Body() dto: ConvertRFQToPODto) {
    return this.rfqService.convertToPO(id, dto);
  }
}
