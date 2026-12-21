import { Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AlertRuleInput, AlertRuleService } from '../services/alert-rule.service';

@ApiTags('IT Admin - Alert Rules')
@Controller('it-admin/alert-rules')
export class AlertRuleController {
  constructor(private readonly service: AlertRuleService) {}

  @Get()
  @ApiOperation({
    summary:
      "The built-in security alert rules with this company's settings and recent alert counts",
  })
  async list() {
    return this.service.list();
  }

  @Put(':key')
  @ApiOperation({
    summary: 'Turn a rule on/off, set its severity, threshold, window and who is told',
  })
  async update(@Param('key') key: string, @Body() body: AlertRuleInput, @Req() req: any) {
    return this.service.update(key, body, req.user?.id);
  }

  @Put(':key/reset')
  @ApiOperation({ summary: "Back to the rule's default settings" })
  async reset(@Param('key') key: string) {
    return this.service.reset(key);
  }
}
