import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { SLAService } from '../services/sla.service';
import { WorkflowAnalyticsService } from '../services/workflow-analytics.service';

const parseDate = (value: string | undefined, name: string): Date | undefined => {
    if (!value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        throw new BadRequestException(`${name} must be a date`);
    }
    return date;
};

/** Approval analytics and SLA status, derived from the persisted approvals of the caller's company. */
@Controller('api/workflow/analytics')
export class WorkflowAnalyticsController {
    constructor(
        private readonly analyticsService: WorkflowAnalyticsService,
        private readonly slaService: SLAService,
    ) { }

    @Get('metrics')
    async getMetrics(
        @Query('workflowType') workflowType?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return {
            success: true,
            data: await this.analyticsService.getWorkflowMetrics(
                workflowType,
                parseDate(startDate, 'startDate'),
                parseDate(endDate, 'endDate'),
            ),
        };
    }

    @Get('sla/definitions')
    getSLADefinitions() {
        return {
            success: true,
            data: this.slaService.getDefinitions(),
        };
    }

    @Get('sla/active')
    async getActiveSLAs() {
        return {
            success: true,
            data: await this.slaService.getAllActiveSLAs(),
        };
    }

    @Get('sla/breached')
    async getBreachedSLAs() {
        return {
            success: true,
            data: await this.slaService.getBreachedSLAs(),
        };
    }

    @Get('sla/warnings')
    async getWarningSLAs() {
        return {
            success: true,
            data: await this.slaService.getWarningSLAs(),
        };
    }

    @Get('workflow/:id')
    async getWorkflowPerformance(@Param('id') id: string) {
        return {
            success: true,
            data: await this.analyticsService.getWorkflowPerformance(id),
        };
    }
}
