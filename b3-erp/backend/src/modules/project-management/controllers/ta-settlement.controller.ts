import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { TASettlementService } from '../services/ta-settlement.service';

/** Travel claims of field engineers against a project (HR travel expense claims). */
@Controller('api/project-management/ta-settlement')
export class TASettlementController {
  constructor(private readonly taService: TASettlementService) {}

  @Get('claims')
  listClaims(@Query('projectId') projectId?: string) {
    return this.taService.listClaims(projectId);
  }

  @Post('claims')
  createClaim(
    @Body() body: { projectId: string; amount: number; description: string; date?: string },
  ) {
    return this.taService.createClaim(body);
  }

  @Put('claims/:id/approve')
  approveClaim(@Param('id') claimId: string) {
    return this.taService.approveClaim(claimId);
  }

  @Put('claims/:id/reject')
  rejectClaim(@Param('id') claimId: string, @Body('reason') reason: string) {
    return this.taService.rejectClaim(claimId, reason);
  }
}
