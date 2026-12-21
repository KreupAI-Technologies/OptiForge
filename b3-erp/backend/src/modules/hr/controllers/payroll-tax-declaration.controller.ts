import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PayrollTaxDeclarationService } from '../services/payroll-tax-declaration.service';
import {
  ProofDto,
  RevisionReasonDto,
  SaveDeclarationDto,
  VerifyDeclarationDto,
} from '../dto/payroll-revision.dto';

@ApiTags('HR - Payroll Tax Declarations')
@Controller('hr/tax-declarations')
export class PayrollTaxDeclarationController {
  constructor(private readonly service: PayrollTaxDeclarationService) {}

  @Get()
  list(@Query('financialYear') financialYear?: string, @Query('status') status?: string) {
    return this.service.list(financialYear, status);
  }

  /** Create or update the employee's draft for the year. */
  @Post()
  save(@Body() body: SaveDeclarationDto) {
    return this.service.save(body);
  }

  @Post(':id/proofs')
  addProof(@Param('id') id: string, @Body() body: ProofDto) {
    return this.service.addProof(id, body);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.service.submit(id);
  }

  @Post(':id/verify')
  verify(@Param('id') id: string, @Body() body: VerifyDeclarationDto) {
    return this.service.verify(id, body);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string) {
    return this.service.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: RevisionReasonDto) {
    return this.service.reject(id, body.reason);
  }
}
