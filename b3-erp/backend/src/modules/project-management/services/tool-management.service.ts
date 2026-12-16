import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { ToolDeployment, ToolDeploymentStatus } from '../entities/tool-deployment.entity';
import { InstallationTool, InstallationToolStatus } from '../entities/installation-tool.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';

const currentUser = (): string | undefined => TenantContext.current()?.username ?? TenantContext.current()?.userId;

/** Where a tool goes when it comes back from site. */
const RETURN_TOOL_STATUS: Record<string, InstallationToolStatus> = {
    [ToolDeploymentStatus.RETURNED]: InstallationToolStatus.AVAILABLE,
    [ToolDeploymentStatus.DAMAGED]: InstallationToolStatus.MAINTENANCE,
    [ToolDeploymentStatus.LOST]: InstallationToolStatus.MISSING,
};

export type DeploymentView = ToolDeployment & { toolName: string | null; category: string | null };

@Injectable()
export class ToolManagementService {
    constructor(
        @InjectRepository(ToolDeployment)
        private toolDeploymentRepository: Repository<ToolDeployment>,
        @InjectRepository(InstallationTool)
        private toolRepository: Repository<InstallationTool>,
    ) { }

    // --- Tool register ---

    async listTools(filter: { status?: string; search?: string } = {}): Promise<InstallationTool[]> {
        const base = filter.status ? { status: filter.status as InstallationToolStatus } : {};
        const where = filter.search
            ? [{ ...base, code: ILike(`%${filter.search}%`) }, { ...base, name: ILike(`%${filter.search}%`) }]
            : base;
        return this.toolRepository.find({ where, order: { code: 'ASC' } });
    }

    async createTool(data: { code: string; name: string; category?: string; condition?: string; notes?: string }): Promise<InstallationTool> {
        const code = data.code.trim().toUpperCase();
        if (await this.toolRepository.findOne({ where: { code } })) {
            throw new ConflictException(`Tool ${code} is already in the register`);
        }
        return this.toolRepository.save(
            this.toolRepository.create({
                code,
                name: data.name.trim(),
                category: data.category ?? 'Hand Tool',
                condition: data.condition ?? 'Good',
                notes: data.notes ?? null,
                status: InstallationToolStatus.AVAILABLE,
                lastCheckedAt: new Date(),
            }),
        );
    }

    async updateTool(
        id: string,
        data: { name?: string; category?: string; condition?: string; status?: InstallationToolStatus; notes?: string },
    ): Promise<InstallationTool> {
        const tool = await this.toolRepository.findOne({ where: { id } });
        if (!tool) throw new NotFoundException('Tool not found');
        if (data.status !== undefined && data.status !== tool.status) {
            if (data.status === InstallationToolStatus.ISSUED || tool.status === InstallationToolStatus.ISSUED) {
                throw new BadRequestException('Issue and return a tool through site deployments');
            }
            tool.status = data.status;
        }
        if (data.name !== undefined) tool.name = data.name.trim();
        if (data.category !== undefined) tool.category = data.category;
        if (data.condition !== undefined) {
            tool.condition = data.condition;
            tool.lastCheckedAt = new Date();
        }
        if (data.notes !== undefined) tool.notes = data.notes;
        return this.toolRepository.save(tool);
    }

    // --- Deployments ---

    /** Issue a tool from the register to a project site. The tool must be available. */
    async issueToolToSite(toolCode: string, projectId: string, condition?: string, issuedBy?: string): Promise<ToolDeployment> {
        const code = toolCode.trim().toUpperCase();
        const tool = await this.toolRepository.findOne({ where: { code } });
        if (!tool) throw new NotFoundException(`Tool ${code} is not in the tool register`);
        // Claim the tool atomically so two sites cannot issue it at once.
        const claimed = await this.toolRepository.update(
            { id: tool.id, status: InstallationToolStatus.AVAILABLE },
            { status: InstallationToolStatus.ISSUED, currentProjectId: projectId },
        );
        if (!claimed.affected) {
            throw new BadRequestException(`Tool ${code} is not available (${tool.status})`);
        }
        return this.toolDeploymentRepository.save(
            this.toolDeploymentRepository.create({
                toolId: code,
                projectId,
                conditionAtIssue: condition || tool.condition,
                status: ToolDeploymentStatus.ISSUED,
                issuedBy: issuedBy || currentUser(),
                issuedAt: new Date(),
            }),
        );
    }

    /** Issue several register tools to one site (tool prep). Refused as a whole when any tool is not available. */
    async issueTools(projectId: string, toolCodes: string[]): Promise<ToolDeployment[]> {
        if (!toolCodes.length) throw new BadRequestException('Select at least one tool');
        const codes = [...new Set(toolCodes.map((c) => c.trim().toUpperCase()))];
        const tools = await this.toolRepository.find({ where: codes.map((code) => ({ code })) });
        const unavailable = codes.filter(
            (c) => tools.find((t) => t.code === c)?.status !== InstallationToolStatus.AVAILABLE,
        );
        if (unavailable.length) {
            throw new BadRequestException(`Not available for issue: ${unavailable.join(', ')}`);
        }
        const issued: ToolDeployment[] = [];
        for (const code of codes) {
            issued.push(await this.issueToolToSite(code, projectId));
        }
        return issued;
    }

    async returnToolFromSite(
        deploymentId: string,
        data: { condition?: string; depreciation?: number; outcome?: string; returnedBy?: string },
    ): Promise<ToolDeployment> {
        const deployment = await this.toolDeploymentRepository.findOne({ where: { id: deploymentId } });
        if (!deployment) {
            throw new NotFoundException(`Tool deployment with ID ${deploymentId} not found`);
        }
        if (deployment.status !== ToolDeploymentStatus.ISSUED) {
            throw new BadRequestException(`Tool ${deployment.toolId} is not on site (${deployment.status})`);
        }
        const outcome = (data.outcome ?? ToolDeploymentStatus.RETURNED) as ToolDeploymentStatus;
        deployment.status = outcome;
        deployment.conditionAtReturn = data.condition ?? (outcome === ToolDeploymentStatus.LOST ? 'Lost' : 'Good');
        deployment.depreciationValue = data.depreciation ?? 0;
        deployment.returnedAt = new Date();
        deployment.returnedBy = data.returnedBy || currentUser() || '';
        const saved = await this.toolDeploymentRepository.save(deployment);

        const tool = await this.toolRepository.findOne({ where: { code: deployment.toolId } });
        if (tool) {
            tool.status = RETURN_TOOL_STATUS[outcome] ?? InstallationToolStatus.AVAILABLE;
            tool.currentProjectId = null;
            tool.lastCheckedAt = new Date();
            if (data.condition && ['Good', 'Fair', 'Poor'].includes(data.condition)) tool.condition = data.condition;
            if (outcome === ToolDeploymentStatus.DAMAGED) tool.condition = 'Poor';
            await this.toolRepository.save(tool);
        }
        return saved;
    }

    private async withToolNames(rows: ToolDeployment[]): Promise<DeploymentView[]> {
        const tools = await this.toolRepository.find();
        const byCode = new Map(tools.map((t) => [t.code, t]));
        return rows.map((d) => ({
            ...d,
            toolName: byCode.get(d.toolId)?.name ?? null,
            category: byCode.get(d.toolId)?.category ?? null,
        }));
    }

    async getDeployedTools(projectId: string): Promise<DeploymentView[]> {
        return this.withToolNames(
            await this.toolDeploymentRepository.find({ where: { projectId }, order: { issuedAt: 'DESC' } }),
        );
    }

    /** Every deployment of one tool, newest first. */
    async getToolHistory(toolCode: string): Promise<DeploymentView[]> {
        return this.withToolNames(
            await this.toolDeploymentRepository.find({
                where: { toolId: toolCode.trim().toUpperCase() },
                order: { issuedAt: 'DESC' },
            }),
        );
    }

    async getAllDeployments(): Promise<DeploymentView[]> {
        return this.withToolNames(await this.toolDeploymentRepository.find({ order: { issuedAt: 'DESC' } }));
    }
}
