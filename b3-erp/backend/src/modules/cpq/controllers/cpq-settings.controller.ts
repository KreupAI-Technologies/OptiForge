import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CPQIntegration, CPQSettings } from '../entities/cpq-settings.entity';
import { CPQSettingsService, redactIntegration } from '../services/cpq-settings.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('cpq/settings')
export class CPQSettingsController {
  constructor(private readonly cpqSettingsService: CPQSettingsService) {}

  // General Settings
  @Get()
  getSettings(
    @Headers('x-company-id') companyId: string,
  ): Promise<CPQSettings> {
    return this.cpqSettingsService.getSettings(companyId);
  }

  @Patch()
  updateSettings(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(CPQSettings)) data: Partial<CPQSettings>,
  ): Promise<CPQSettings> {
    return this.cpqSettingsService.updateSettings(companyId, data);
  }

  // Integrations
  @Post('integrations')
  createIntegration(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(CPQIntegration)) data: Partial<CPQIntegration>,
  ): Promise<CPQIntegration> {
    return this.cpqSettingsService.createIntegration(companyId, data).then(redactIntegration);
  }

  @Get('integrations')
  findAllIntegrations(
    @Headers('x-company-id') companyId: string,
    @Query('integrationType') integrationType?: string,
    @Query('isActive') isActive?: string,
  ): Promise<CPQIntegration[]> {
    return this.cpqSettingsService
      .findAllIntegrations(companyId, {
        integrationType,
        isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      })
      .then((rows) => rows.map(redactIntegration));
  }

  @Get('integrations/:id')
  findIntegrationById(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<CPQIntegration> {
    return this.cpqSettingsService.findIntegrationById(companyId, id).then(redactIntegration);
  }

  @Patch('integrations/:id')
  updateIntegration(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CPQIntegration)) data: Partial<CPQIntegration>,
  ): Promise<CPQIntegration> {
    return this.cpqSettingsService.updateIntegration(companyId, id, data).then(redactIntegration);
  }

  @Delete('integrations/:id')
  deleteIntegration(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.cpqSettingsService.deleteIntegration(companyId, id);
  }

  @Post('integrations/:id/test')
  testIntegration(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<{ success: boolean; message: string; httpStatus?: number }> {
    return this.cpqSettingsService.testIntegration(companyId, id);
  }

  @Post('integrations/:id/sync')
  recordIntegrationSync(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() body: { status: 'success' | 'failed'; error?: string },
  ): Promise<void> {
    return this.cpqSettingsService.recordIntegrationSync(
      companyId,
      id,
      body.status,
      body.error,
    );
  }
}
