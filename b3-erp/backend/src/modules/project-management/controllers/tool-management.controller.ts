import { Controller, Get, Post, Patch, Body, Param, Query } from '@nestjs/common';
import { ToolManagementService } from '../services/tool-management.service';
import {
    CreateInstallationToolDto,
    IssueToolDto,
    IssueToolsDto,
    ReturnToolDto,
    UpdateInstallationToolDto,
} from '../dto/installation-tool.dto';
import { actorOr } from '../../../common/tenancy/tenant-context';

@Controller('project-management/tools')
export class ToolManagementController {
    constructor(private readonly toolManagementService: ToolManagementService) { }

    // --- Tool register ---

    @Get('register')
    listTools(@Query('status') status?: string, @Query('search') search?: string) {
        return this.toolManagementService.listTools({ status, search });
    }

    @Post('register')
    createTool(@Body() body: CreateInstallationToolDto) {
        return this.toolManagementService.createTool(body);
    }

    @Patch('register/:id')
    updateTool(@Param('id') id: string, @Body() body: UpdateInstallationToolDto) {
        return this.toolManagementService.updateTool(id, body);
    }

    // --- Site deployments ---

    @Post('issue')
    async issueTool(@Body() body: IssueToolDto) {
        return await this.toolManagementService.issueToolToSite(
            body.toolId,
            body.projectId,
            body.condition,
            actorOr(body.issuedBy),
        );
    }

    @Post('issue-batch')
    issueTools(@Body() body: IssueToolsDto) {
        return this.toolManagementService.issueTools(body.projectId, body.toolIds);
    }

    @Post('return')
    async returnTool(@Body() body: ReturnToolDto) {
        return await this.toolManagementService.returnToolFromSite(body.deploymentId, body);
    }

    @Get('history/:toolId')
    getToolHistory(@Param('toolId') toolId: string) {
        return this.toolManagementService.getToolHistory(toolId);
    }

    @Get('project/:projectId')
    async getDeployedTools(@Param('projectId') projectId: string) {
        return await this.toolManagementService.getDeployedTools(projectId);
    }

    @Get('all')
    async getAllDeployments() {
        return await this.toolManagementService.getAllDeployments();
    }
}
