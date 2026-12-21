import { Body, Controller, Get, Put, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { LicenseService, SubscriptionInput } from '../services/license.service';

@ApiTags('IT Admin - Licence')
@Controller('it-admin/license')
export class LicenseController {
  constructor(private readonly service: LicenseService) {}

  @Get()
  @ApiOperation({
    summary: "This company's subscription: plan, seats used / limit, modules, period",
  })
  async current() {
    return this.service.current();
  }

  @Get('seats')
  @ApiOperation({ summary: 'Users holding a seat (Active, Pending Activation, Locked)' })
  async seats() {
    return this.service.seatHolders();
  }

  @Put()
  @ApiOperation({ summary: 'Set the subscription of the selected company (system administrators)' })
  async update(@Body() body: SubscriptionInput, @Req() req: any) {
    return this.service.update(body ?? {}, req.user ?? {});
  }
}
