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
import {
  PurchaseReturnDebitNoteView,
  PurchaseReturnService,
  ReturnableGoodsReceipt,
} from '../services/purchase-return.service';
import { PaginatedResponse } from '../../../common/dto/pagination.dto';
import {
  CreatePurchaseReturnFromGrnDto,
  PurchaseReturnQueryDto,
  CompletePurchaseReturnDto,
  DispatchPurchaseReturnDto,
  PurchaseReturnNoteDto,
  RejectPurchaseReturnDto,
  CreatePurchaseReturnDto,
  UpdatePurchaseReturnDto,
  PurchaseReturnResponseDto,
  VendorReceivedPurchaseReturnDto,
} from '../dto';

@ApiTags('Procurement - Purchase Returns')
@Controller('procurement/purchase-returns')
export class PurchaseReturnController {
  constructor(private readonly returnService: PurchaseReturnService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new purchase return' })
  async create(@Body() createDto: CreatePurchaseReturnDto): Promise<PurchaseReturnResponseDto> {
    return this.returnService.create(createDto);
  }

  @Post('from-goods-receipt')
  @ApiOperation({
    summary: 'Return the goods an inspected receipt rejected (creates a draft purchase return)',
  })
  createFromGoodsReceipt(
    @Body() dto: CreatePurchaseReturnFromGrnDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.createFromGoodsReceipt(dto.goodsReceiptId, {
      reason: dto.reason,
      returnReason: dto.returnReason,
    });
  }

  @Get()
  @ApiOperation({
    summary: 'List purchase returns (filter by status, vendor, receipt, text; paged)',
  })
  findAll(
    @Query() query: PurchaseReturnQueryDto,
  ): Promise<PaginatedResponse<PurchaseReturnResponseDto>> {
    return this.returnService.findAll(query);
  }

  @Get('vendors')
  @ApiOperation({ summary: 'Vendors that have purchase returns (for the list filter)' })
  vendors(): Promise<Array<{ vendorId: string; vendorName: string; returns: number }>> {
    return this.returnService.vendors();
  }

  @Get('returnable-goods-receipts')
  @ApiOperation({ summary: 'Inspected goods receipts with rejected goods not yet on a return' })
  returnableGoodsReceipts(): Promise<ReturnableGoodsReceipt[]> {
    return this.returnService.returnableGoodsReceipts();
  }

  @Get(':id/debit-note')
  @ApiOperation({
    summary: 'The supplier debit note raised on dispatch, and the invoice it applies to',
  })
  debitNote(@Param('id') id: string): Promise<PurchaseReturnDebitNoteView> {
    return this.returnService.debitNote(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get purchase return by ID' })
  async findOne(@Param('id') id: string): Promise<PurchaseReturnResponseDto> {
    return this.returnService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update purchase return' })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdatePurchaseReturnDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete purchase return' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.returnService.remove(id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit a purchase return for approval' })
  submit(@Param('id') id: string): Promise<PurchaseReturnResponseDto> {
    return this.returnService.submit(id);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve purchase return' })
  approve(
    @Param('id') id: string,
    @Body() dto: PurchaseReturnNoteDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.approve(id, dto.notes);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject a submitted purchase return' })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectPurchaseReturnDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.reject(id, dto.reason);
  }

  @Post(':id/dispatch')
  @ApiOperation({ summary: 'Record the goods leaving for the vendor' })
  dispatch(
    @Param('id') id: string,
    @Body() dto: DispatchPurchaseReturnDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.dispatch(id, dto);
  }

  @Post(':id/vendor-received')
  @ApiOperation({ summary: 'Record that the vendor received the dispatched goods' })
  vendorReceived(
    @Param('id') id: string,
    @Body() dto: VendorReceivedPurchaseReturnDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.vendorReceived(id, dto);
  }

  @Post(':id/complete')
  @ApiOperation({ summary: "Close the return with the vendor's credit note" })
  complete(
    @Param('id') id: string,
    @Body() dto: CompletePurchaseReturnDto,
  ): Promise<PurchaseReturnResponseDto> {
    return this.returnService.complete(id, dto);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel a purchase return before dispatch' })
  cancel(@Param('id') id: string): Promise<PurchaseReturnResponseDto> {
    return this.returnService.cancel(id);
  }
}
