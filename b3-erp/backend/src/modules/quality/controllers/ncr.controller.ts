import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { NCRService } from '../services/ncr.service';
import { CreateNCRDto, UpdateNCRDto } from '../dto';
import { AssignNCRDto, CloseNCRDto, RejectNCRDto } from '../dto/ncr-actions.dto';
import { NCRStatus } from '../entities/ncr.entity';

@Controller('quality/ncr')
export class NCRController {
    constructor(private readonly ncrService: NCRService) { }

    @Post()
    create(@Body() createNCRDto: CreateNCRDto) {
        return this.ncrService.create(createNCRDto);
    }

    @Get()
    findAll(@Query('status') status?: NCRStatus, @Query('inspectionId') inspectionId?: string) {
        return this.ncrService.findAll({ status, inspectionId: inspectionId || undefined });
    }

    /** Counts by status, severity and source for the quality dashboard. */
    @Get('statistics')
    statistics() {
        return this.ncrService.statistics();
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.ncrService.findOne(id);
    }

    @Patch(':id')
    update(@Param('id') id: string, @Body() updateNCRDto: UpdateNCRDto) {
        return this.ncrService.update(id, updateNCRDto);
    }

    /** Move an open NCR to another workflow stage and/or owner. */
    @Post(':id/assign')
    assign(@Param('id') id: string, @Body() body: AssignNCRDto) {
        return this.ncrService.assign(id, body);
    }

    @Post(':id/close')
    close(@Param('id') id: string, @Body() body: CloseNCRDto) {
        return this.ncrService.close(id, body);
    }

    @Post(':id/reject')
    reject(@Param('id') id: string, @Body() body: RejectNCRDto) {
        return this.ncrService.reject(id, body);
    }

    @Delete(':id')
    remove(@Param('id') id: string) {
        return this.ncrService.remove(id);
    }
}
