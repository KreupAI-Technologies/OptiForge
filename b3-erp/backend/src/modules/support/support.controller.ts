import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Param,
    Body,
    Headers,
    Query,
    HttpCode,
    HttpStatus,
    DefaultValuePipe,
    ParseIntPipe,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiParam,
    ApiQuery,
    ApiBearerAuth,
} from '@nestjs/swagger';
import { SupportManagementService } from './services/support-management.service';
import { KnowledgeBaseService } from './services/knowledge-base.service';
import { CSATService } from './services/csat.service';
import { PrismaBodyPipe } from '../../common/validation/prisma-body.pipe';
import { companyOr } from '../../common/tenancy/tenant-context';

/**
 * The signed-in user's company. The companyId a client sends is only used when
 * there is no company context (scripts, a system admin who picked none): the
 * Prisma-backed reads below are not covered by the tenant query filter.
 */
const scope = (requested?: string | null) => companyOr(requested, '');
/** A create body with its company forced to the caller's. */
const scoped = <T extends { companyId?: string }>(body: T) => ({ ...body, companyId: scope(body?.companyId) });

@ApiTags('Support')
@ApiBearerAuth()
@Controller('support')
export class SupportController {
    constructor(
        private readonly supportService: SupportManagementService,
        private readonly knowledgeBaseService: KnowledgeBaseService,
        private readonly csatService: CSATService,
    ) { }

    // ─── Categories ───────────────────────────────────────────────────────────

    @Get('categories')
    @ApiOperation({ summary: 'List ticket categories' })
    getCategories(@Query('companyId') companyId: string) {
        return this.supportService.getTicketCategories(scope(companyId));
    }

    @Post('categories')
    @ApiOperation({ summary: 'Create a ticket category' })
    createCategory(@Body() body: any) {
        return this.supportService.createTicketCategory(scoped(body));
    }

    // ─── Agents ───────────────────────────────────────────────────────────────

    @Get('agents')
    @ApiOperation({ summary: 'List support agents' })
    @ApiQuery({ name: 'companyId', required: true })
    @ApiQuery({ name: 'status', required: false })
    @ApiQuery({ name: 'teamId', required: false })
    getAgents(
        @Query('companyId') companyId: string,
        @Headers('x-company-id') headerCompanyId?: string,
        @Query('status') status?: string,
        @Query('teamId') teamId?: string,
    ) {
        return this.supportService.getSupportAgents({ companyId: scope(companyId || headerCompanyId), status, teamId });
    }

    @Get('agents/:id')
    @ApiOperation({ summary: 'Get agent details' })
    @ApiParam({ name: 'id', description: 'Agent UUID' })
    getAgent(@Param('id') id: string, @Query('companyId') companyId: string) {
        return this.supportService.getAgentById(id, scope(companyId));
    }

    @Post('agents')
    @ApiOperation({ summary: 'Create a support agent' })
    createAgent(@Body() body: any) {
        return this.supportService.createSupportAgent(scoped(body));
    }

    @Patch('agents/:id/status')
    @ApiOperation({ summary: 'Update agent availability status' })
    @ApiParam({ name: 'id', description: 'Agent UUID' })
    updateAgentStatus(
        @Param('id') id: string,
        @Body() body: { companyId: string; status: string },
    ) {
        return this.supportService.updateAgentStatus(id, scope(body.companyId), body.status);
    }

    @Get('agents/performance')
    @ApiOperation({ summary: 'Get team performance statistics' })
    getTeamPerformance(@Query('companyId') companyId: string) {
        return this.supportService.getTeamPerformance(scope(companyId));
    }

    // ─── SLA Management ───────────────────────────────────────────────────────

    @Get('sla/policies')
    @ApiOperation({ summary: 'List SLA policies' })
    getSLAPolicies(@Query('companyId') companyId: string) {
        return this.supportService.getSLAPolicies(scope(companyId));
    }

    @Get('sla/policies/:id')
    @ApiOperation({ summary: 'Get SLA policy by ID' })
    getSLAPolicy(@Param('id') id: string, @Query('companyId') companyId: string) {
        return this.supportService.getSLAPolicyById(id, scope(companyId));
    }

    @Post('sla/policies')
    @ApiOperation({ summary: 'Create an SLA policy' })
    createSLAPolicy(@Body() body: any) {
        return this.supportService.createSLAPolicy(scoped(body));
    }

    @Put('sla/policies/:id')
    @ApiOperation({ summary: 'Update an SLA policy' })
    updateSLAPolicy(@Param('id') id: string, @Body(new PrismaBodyPipe('SLAPolicy')) body: any) {
        const { companyId, ...data } = body;
        return this.supportService.updateSLAPolicy(id, scope(companyId), data);
    }

    @Get('sla/breaches')
    @ApiOperation({ summary: 'List SLA breaches' })
    getSLABreaches(
        @Query('companyId') companyId: string,
        @Query('breachType') breachType?: string,
        @Query('resolved') resolved?: boolean,
    ) {
        return this.supportService.getSLABreaches({ companyId: scope(companyId), breachType, resolved });
    }

    // ─── IT Assets ────────────────────────────────────────────────────────────

    @Get('assets')
    @ApiOperation({ summary: 'List IT assets' })
    @ApiQuery({ name: 'companyId', required: true })
    @ApiQuery({ name: 'assetType', required: false })
    @ApiQuery({ name: 'status', required: false })
    @ApiQuery({ name: 'search', required: false })
    getAssets(
        @Query('companyId') companyId: string,
        @Query('assetType') assetType?: string,
        @Query('status') status?: string,
        @Query('search') search?: string,
        @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number = 1,
        @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number = 20,
    ) {
        return this.supportService.getITAssets({ companyId: scope(companyId), assetType, status, search, page, limit });
    }

    @Get('assets/:id')
    @ApiOperation({ summary: 'Get IT asset details' })
    getAsset(@Param('id') id: string, @Query('companyId') companyId: string) {
        return this.supportService.getITAssetById(id, scope(companyId));
    }

    @Post('assets')
    @ApiOperation({ summary: 'Register a new IT asset' })
    createAsset(@Body() body: any) {
        return this.supportService.createITAsset(scoped(body));
    }

    @Put('assets/:id')
    @ApiOperation({ summary: 'Update IT asset details' })
    updateAsset(@Param('id') id: string, @Body(new PrismaBodyPipe('ITAsset')) body: any) {
        const { companyId, ...data } = body;
        return this.supportService.updateITAsset(id, scope(companyId), data);
    }

    @Post('assets/maintenance')
    @ApiOperation({ summary: 'Create a maintenance record for an IT asset' })
    createMaintenanceRecord(@Body() body: any) {
        return this.supportService.createMaintenanceRecord(scoped(body));
    }

    // ─── Software Licenses ────────────────────────────────────────────────────

    @Get('licenses')
    @ApiOperation({ summary: 'List software licenses' })
    getLicenses(
        @Query('companyId') companyId: string,
        @Query('status') status?: string,
        @Query('licenseType') licenseType?: string,
        @Query('search') search?: string,
    ) {
        return this.supportService.getSoftwareLicenses({ companyId: scope(companyId), status, licenseType, search });
    }

    @Post('licenses')
    @ApiOperation({ summary: 'Register a new software license' })
    createLicense(@Body() body: any) {
        return this.supportService.createSoftwareLicense(scoped(body));
    }

    // ─── Automation ───────────────────────────────────────────────────────────
    // NOTE: automation/rules list+get+create are served by the TypeORM-backed
    // SupportAutomationRuleController (@Controller('support/automation/rules')).
    // The old Prisma-based handlers here were removed (the Prisma model has no
    // backing table and 500'd).

    @Get('automation/escalation-rules')
    @ApiOperation({ summary: 'List escalation rules' })
    getEscalationRules(@Query('companyId') companyId: string) {
        return this.supportService.getEscalationRules(scope(companyId));
    }

    @Post('automation/escalation-rules')
    @ApiOperation({ summary: 'Create an escalation rule' })
    createEscalationRule(@Body() body: any) {
        return this.supportService.createEscalationRule(scoped(body));
    }

    // ─── Canned Responses ─────────────────────────────────────────────────────

    @Get('canned-responses')
    @ApiOperation({ summary: 'List canned responses' })
    getCannedResponses(
        @Query('companyId') companyId: string,
        @Query('category') category?: string,
    ) {
        return this.supportService.getCannedResponses(scope(companyId), category);
    }

    @Post('canned-responses')
    @ApiOperation({ summary: 'Create a canned response' })
    createCannedResponse(@Body() body: any) {
        return this.supportService.createCannedResponse(scoped(body));
    }

    // ─── Known Errors / ITIL ──────────────────────────────────────────────────

    @Get('known-errors')
    @ApiOperation({ summary: 'List known errors (ITIL)' })
    getKnownErrors(@Query('companyId') companyId: string) {
        return this.supportService.getKnownErrors(scope(companyId));
    }

    @Post('known-errors')
    @ApiOperation({ summary: 'Create a known error record' })
    createKnownError(@Body() body: any) {
        return this.supportService.createKnownError(scoped(body));
    }
}
