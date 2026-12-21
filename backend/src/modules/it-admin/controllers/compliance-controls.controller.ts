import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ComplianceControlsService } from '../services/compliance-controls.service';

@ApiTags('IT Admin - Compliance')
@Controller('it-admin/compliance-controls')
export class ComplianceControlsController {
  constructor(private readonly service: ComplianceControlsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Security controls checked live for this company, with evidence and the clauses they support',
  })
  evaluate() {
    return this.service.evaluate();
  }
}
