import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IntegrationStatusService } from '../services/integration-status.service';

@ApiTags('IT Admin - Integrations')
@Controller('it-admin/integrations')
export class IntegrationStatusController {
  constructor(private readonly service: IntegrationStatusService) {}

  @Get('status')
  @ApiOperation({
    summary:
      'Live status of email, SSO, webhooks, MES links, file storage, SMS and browser push for this company',
  })
  status() {
    return this.service.status();
  }
}
