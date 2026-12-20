import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { ReplenishmentService } from '../services/replenishment.service';
import { LowStockAlertService } from '../services/low-stock-alert.service';
import { AutoReplenishmentService } from '../services/auto-replenishment.service';
import {
    CreateAutoReplenishmentConfigDto,
    UpdateAutoReplenishmentConfigDto,
    ToggleAutoReplenishmentConfigDto,
    CreateReorderRuleDto,
    UpdateReorderRuleDto,
    ToggleReorderRuleDto,
    SendLowStockEmailDto,
} from '../dto/replenishment.dto';

@ApiTags('Inventory - Replenishment')
@Controller('inventory/replenishment')
export class ReplenishmentController {
    constructor(
        private readonly replenishmentService: ReplenishmentService,
        private readonly lowStockAlerts: LowStockAlertService,
        private readonly autoReplenishment: AutoReplenishmentService,
    ) {}

    @Post('low-stock/email')
    @ApiOperation({ summary: 'Email the items at or below their reorder level' })
    async emailLowStock(@Body() dto: SendLowStockEmailDto) {
        return this.lowStockAlerts.send(dto.recipients, dto.warehouseId);
    }

    // ---- Auto-replenishment configs ----

    @Post('configs/:id/run')
    @ApiOperation({ summary: 'Run an auto-replenishment configuration now' })
    @ApiParam({ name: 'id' })
    async runConfig(@Param('id', ParseUUIDPipe) id: string) {
        return this.autoReplenishment.runNow(id);
    }

    @Get('runs')
    @ApiOperation({ summary: 'Auto-replenishment run history, newest first' })
    async runs(@Query('configId') configId?: string, @Query('limit') limit?: string) {
        return this.autoReplenishment.history(configId || undefined, Number(limit) || 50);
    }

    @Get('configs')
    @ApiOperation({ summary: 'List auto-replenishment configurations' })
    @ApiResponse({ status: HttpStatus.OK })
    async listConfigs() {
        return this.replenishmentService.findAllConfigs();
    }

    @Post('configs')
    @ApiOperation({ summary: 'Create an auto-replenishment configuration' })
    @ApiResponse({ status: HttpStatus.CREATED })
    async createConfig(@Body() dto: CreateAutoReplenishmentConfigDto) {
        return this.replenishmentService.createConfig(dto);
    }

    @Put('configs/:id')
    @ApiOperation({ summary: 'Update an auto-replenishment configuration' })
    @ApiParam({ name: 'id' })
    async updateConfig(
        @Param('id') id: string,
        @Body() dto: UpdateAutoReplenishmentConfigDto,
    ) {
        return this.replenishmentService.updateConfig(id, dto);
    }

    @Patch('configs/:id/toggle')
    @ApiOperation({ summary: 'Enable/disable an auto-replenishment configuration' })
    @ApiParam({ name: 'id' })
    async toggleConfig(
        @Param('id') id: string,
        @Body() dto: ToggleAutoReplenishmentConfigDto,
    ) {
        return this.replenishmentService.toggleConfig(id, dto.enabled);
    }

    @Delete('configs/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete an auto-replenishment configuration' })
    @ApiParam({ name: 'id' })
    async deleteConfig(@Param('id') id: string) {
        await this.replenishmentService.deleteConfig(id);
    }

    // ---- Reorder rules ----

    @Get('rules')
    @ApiOperation({ summary: 'List reorder rules' })
    @ApiResponse({ status: HttpStatus.OK })
    async listRules() {
        return this.replenishmentService.findAllRules();
    }

    @Post('rules')
    @ApiOperation({ summary: 'Create a reorder rule' })
    @ApiResponse({ status: HttpStatus.CREATED })
    async createRule(@Body() dto: CreateReorderRuleDto) {
        return this.replenishmentService.createRule(dto);
    }

    @Put('rules/:id')
    @ApiOperation({ summary: 'Update a reorder rule' })
    @ApiParam({ name: 'id' })
    async updateRule(@Param('id') id: string, @Body() dto: UpdateReorderRuleDto) {
        return this.replenishmentService.updateRule(id, dto);
    }

    @Patch('rules/:id/toggle')
    @ApiOperation({ summary: 'Activate or deactivate a reorder rule' })
    @ApiParam({ name: 'id' })
    async toggleRule(@Param('id') id: string, @Body() dto: ToggleReorderRuleDto) {
        return this.replenishmentService.updateRule(id, { isActive: dto.isActive });
    }

    @Delete('rules/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a reorder rule' })
    @ApiParam({ name: 'id' })
    async deleteRule(@Param('id') id: string) {
        await this.replenishmentService.deleteRule(id);
    }
}
