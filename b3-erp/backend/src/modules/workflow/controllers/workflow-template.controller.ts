import { Controller, Get, Post, Put, Delete, Body, Param, Query, BadRequestException } from '@nestjs/common';
import { WorkflowTemplateService } from '../services/workflow-template.service';

/** Approval workflow templates of the caller's company (stored in workflow_config_templates). */
@Controller('api/workflow/templates')
export class WorkflowTemplateController {
    constructor(private readonly templateService: WorkflowTemplateService) { }

    @Get()
    async getAllTemplates(@Query('category') category?: string) {
        return {
            success: true,
            data: category
                ? await this.templateService.getTemplatesByCategory(category)
                : await this.templateService.getAllTemplates(),
        };
    }

    @Get(':id')
    async getTemplate(@Param('id') id: string) {
        return {
            success: true,
            data: await this.templateService.getTemplateById(id),
        };
    }

    @Post()
    async createTemplate(@Body() template: Record<string, any>) {
        return {
            success: true,
            data: await this.templateService.createTemplate(template),
        };
    }

    /**
     * Import a template from a JSON definition.
     * Accepts either a single template object or { template: {...} } wrapper,
     * strips any incoming id/timestamps so a fresh record is created.
     */
    @Post('import')
    async importTemplate(@Body() body: any) {
        const raw = body?.template ?? body ?? {};
        if (!raw.name) {
            throw new BadRequestException('Imported template must include a "name".');
        }
        const { id, createdAt, updatedAt, key, ...definition } = raw;
        return {
            success: true,
            data: await this.templateService.createTemplate({
                ...definition,
                isActive: definition.isActive ?? true,
            }),
        };
    }

    @Put(':id')
    async updateTemplate(@Param('id') id: string, @Body() updates: Record<string, any>) {
        return {
            success: true,
            data: await this.templateService.updateTemplate(id, updates),
        };
    }

    @Delete(':id')
    async deleteTemplate(@Param('id') id: string) {
        await this.templateService.deleteTemplate(id);
        return {
            success: true,
            message: 'Template deleted successfully',
        };
    }

    @Post(':id/instantiate')
    async instantiateTemplate(@Param('id') id: string, @Body() context: Record<string, any>) {
        return {
            success: true,
            data: await this.templateService.instantiateTemplate(id, context),
        };
    }
}
