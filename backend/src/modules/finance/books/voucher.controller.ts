import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateVoucherDto } from './voucher.dto';
import { VoucherService } from './voucher.service';

@ApiTags('Finance - Vouchers')
@Controller('finance/vouchers')
export class VoucherController {
  constructor(private readonly vouchers: VoucherService) {}

  @Get('ledgers')
  @ApiOperation({ summary: 'Accounts, customers and suppliers a voucher line can name' })
  ledgers() {
    return this.vouchers.ledgers();
  }

  @Post()
  @ApiOperation({ summary: 'Enter a contra, payment, receipt or journal voucher' })
  create(@Body() dto: CreateVoucherDto) {
    return this.vouchers.create(dto);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve a voucher and enter it in the books' })
  approve(@Param('id', ParseUUIDPipe) id: string) {
    return this.vouchers.approve(id);
  }

  @Post(':id/regular')
  @ApiOperation({ summary: 'Make an optional or memorandum voucher regular' })
  makeRegular(@Param('id', ParseUUIDPipe) id: string) {
    return this.vouchers.makeRegular(id);
  }
}
