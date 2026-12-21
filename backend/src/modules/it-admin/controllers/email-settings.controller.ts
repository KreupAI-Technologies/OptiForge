import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { EmailSettingsInput, EmailSettingsService } from '../services/email-settings.service';

@ApiTags('IT Admin - Email Settings')
@Controller('it-admin/email')
export class EmailSettingsController {
  constructor(private readonly service: EmailSettingsService) {}

  @Get('settings')
  @ApiOperation({
    summary: "The signed-in company's outgoing mail settings (password never returned)",
  })
  async getSettings() {
    return this.service.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Save outgoing mail settings; an empty password keeps the saved one' })
  async saveSettings(@Body() body: EmailSettingsInput) {
    return this.service.saveSettings(body ?? {});
  }

  @Get('stats')
  @ApiOperation({ summary: 'Delivery figures for this month from the email log' })
  async stats() {
    return this.service.stats();
  }

  @Get('log')
  @ApiOperation({ summary: 'Recent outgoing emails with their result' })
  @ApiQuery({ name: 'status', required: false, enum: ['sent', 'failed', 'skipped'] })
  @ApiQuery({ name: 'limit', required: false })
  async log(@Query('status') status?: string, @Query('limit') limit?: string) {
    return this.service.recent({ status, limit: limit ? Number(limit) : undefined });
  }

  @Post('test')
  @ApiOperation({ summary: 'Really send a test email through the settings given (or saved)' })
  async test(@Body() body: { toAddress?: string; settings?: EmailSettingsInput }) {
    return this.service.sendTest(body ?? {});
  }
}
