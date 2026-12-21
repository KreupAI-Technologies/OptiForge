import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AlertStatusInput, SecurityAlertService } from '../services/security-alert.service';

@ApiTags('IT Admin - Security Alerts')
@Controller('it-admin/security-alerts')
export class SecurityAlertController {
  constructor(private readonly service: SecurityAlertService) {}

  @Get()
  @ApiOperation({ summary: "This company's security alerts, newest first" })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query('severity') severity?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.findAll({
      severity,
      status,
      type,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('summary')
  @ApiOperation({ summary: 'Open, critical, high, last 24 hours and resolved counts' })
  async summary() {
    return this.service.summary();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One security alert' })
  async findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post(':id/status')
  @ApiOperation({
    summary: 'Investigate, resolve or dismiss an alert (resolve/dismiss need a note)',
  })
  async setStatus(@Param('id') id: string, @Body() body: AlertStatusInput, @Req() req: any) {
    return this.service.setStatus(id, body, req.user ?? {});
  }
}
