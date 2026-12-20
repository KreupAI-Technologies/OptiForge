import { Controller, Get, Post, Patch, Body, Param, Query } from '@nestjs/common';
import { ProductionService } from '../services/production.service';
import { AddNestingAssetDto, LogProductionOperationDto, NestingStatusDto } from '../dto/pm-execution.dto';
import { SessionActor } from '../../../common/decorators/session-actor.decorator';

@Controller('api/production')
export class ProductionController {
    constructor(private readonly service: ProductionService) { }

    @Post('log')
    logOperation(@Body() data: LogProductionOperationDto) {
        return this.service.logOperation(data as any);
    }

    @Get('logs/:projectId')
    getLogs(@Param('projectId') projectId: string) {
        return this.service.getLogs(projectId);
    }

    @Get('oee/:machineId')
    getOEE(@Param('machineId') machineId: string, @Query('start') start: string, @Query('end') end: string) {
        return this.service.calculateMachineOEE(machineId, new Date(start), new Date(end));
    }

    @Get('nesting/:projectId')
    getNesting(@Param('projectId') projectId: string) {
        return this.service.getNestingAssets(projectId);
    }

    /** Register an uploaded nesting / fabrication file (same name = next revision). */
    @Post('nesting/:projectId')
    addNesting(@Param('projectId') projectId: string, @Body() dto: AddNestingAssetDto) {
        return this.service.addNestingAsset(projectId, dto);
    }

    @Patch('nesting/:id/status')
    setNestingStatus(@Param('id') id: string, @Body() dto: NestingStatusDto) {
        return this.service.setNestingStatus(id, dto.status);
    }

    @Post('trial/:projectId')
    createTrial(@Param('projectId') projectId: string, @SessionActor('inspectedBy') inspectedBy: string) {
        return this.service.createTrialReport(projectId, inspectedBy);
    }

    @Patch('trial/:id')
    updateTrial(@Param('id') id: string, @Body() data: { result: string; notes: string }) {
        return this.service.updateTrialResult(id, data.result, data.notes);
    }
}
