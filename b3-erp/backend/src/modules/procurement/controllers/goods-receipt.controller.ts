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
import { GoodsReceiptService } from '../services/goods-receipt.service';
import { PurchaseReturnService } from '../services/purchase-return.service';
import {
  CreateGoodsReceiptDto,
  UpdateGoodsReceiptDto,
  GoodsReceiptResponseDto,
  GRNQualityCheckDto,
  ReturnRejectedGoodsDto,
  CreateGRNFromPODto,
} from '../dto';

@ApiTags('Procurement - Goods Receipts')
@Controller('procurement/goods-receipts')
export class GoodsReceiptController {
  constructor(
    private readonly grnService: GoodsReceiptService,
    private readonly returnService: PurchaseReturnService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new goods receipt' })
  async create(@Body() createDto: CreateGoodsReceiptDto): Promise<GoodsReceiptResponseDto> {
    return this.grnService.create(createDto);
  }

  @Post('from-po')
  @ApiOperation({ summary: 'Receive goods against an approved purchase order' })
  createFromPO(@Body() dto: CreateGRNFromPODto): Promise<GoodsReceiptResponseDto> {
    return this.grnService.createFromPurchaseOrder(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all goods receipts' })
  async findAll(@Query() filters?: any): Promise<GoodsReceiptResponseDto[]> {
    return this.grnService.findAll(filters);
  }

  @Get('pending')
  @ApiOperation({ summary: 'Get pending goods receipts' })
  async getPendingReceipts(): Promise<any[]> {
    return this.grnService.getPendingReceipts();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get goods receipt by ID' })
  async findOne(@Param('id') id: string): Promise<GoodsReceiptResponseDto> {
    return this.grnService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update goods receipt' })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateGoodsReceiptDto,
  ): Promise<GoodsReceiptResponseDto> {
    return this.grnService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete goods receipt' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.grnService.remove(id);
  }

  @Post(':id/quality-check')
  @ApiOperation({ summary: 'Perform quality check on goods receipt' })
  async qualityCheck(
    @Param('id') id: string,
    @Body() dto: GRNQualityCheckDto,
  ): Promise<GoodsReceiptResponseDto> {
    return this.grnService.qualityCheck(id, dto);
  }

  @Post(':id/return')
  @ApiOperation({
    summary: 'Return the rejected goods to the vendor (creates a draft purchase return)',
  })
  async returnRejected(
    @Param('id') id: string,
    @Body() dto: ReturnRejectedGoodsDto,
  ): Promise<GoodsReceiptResponseDto> {
    await this.returnService.createFromGoodsReceipt(id, dto);
    return this.grnService.findOne(id);
  }

  @Post(':id/post-to-inventory')
  @ApiOperation({ summary: 'Post goods receipt to inventory' })
  async postToInventory(@Param('id') id: string): Promise<GoodsReceiptResponseDto> {
    return this.grnService.postToInventory(id);
  }

  @Post(':id/match-invoice')
  @ApiOperation({ summary: 'Match a goods receipt to a purchase invoice' })
  async matchInvoice(
    @Param('id') id: string,
    @Body() matchData: any,
  ): Promise<GoodsReceiptResponseDto> {
    return this.grnService.matchInvoice(id, matchData);
  }
}
