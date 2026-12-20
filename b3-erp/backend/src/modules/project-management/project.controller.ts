import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { ArchiveProjectDto, AssignManagerDto, BulkUpdateProjectsDto, CloneProjectDto, ProjectNoteDto } from './dto/project-actions.dto';
import { FilesInterceptor } from '@nestjs/platform-express';
import { documentFileFilter, uploadLimits } from '../../common/utils/file-upload.util';
import { ProjectService } from './project.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Project, HandoverStatus } from '../project/entities/project.entity';
import { AttachmentCategory } from '../project/entities/project-attachment.entity';

@Controller('projects')
export class ProjectController {
    constructor(private readonly projectService: ProjectService) { }

    @Post()
    create(@Body() createProjectDto: CreateProjectDto) {
        return this.projectService.create(createProjectDto);
    }

    /** scope: active (default, archived left out), archived or all. */
    @Get()
    findAll(@Query('scope') scope?: string) {
        return this.projectService.findAll(scope === 'archived' || scope === 'all' ? scope : 'active');
    }

    @Post('bulk-update')
    bulkUpdate(@Body() body: BulkUpdateProjectsDto) {
        return this.projectService.bulkUpdate(body);
    }

    @Post(':id/clone')
    clone(@Param('id') id: string, @Body() body: CloneProjectDto) {
        return this.projectService.clone(id, body);
    }

    @Post(':id/archive')
    archive(@Param('id') id: string, @Body() body: ArchiveProjectDto) {
        return this.projectService.archive(id, body);
    }

    @Post(':id/restore')
    restore(@Param('id') id: string) {
        return this.projectService.restore(id);
    }

    @Post(':id/manager')
    assignManager(@Param('id') id: string, @Body() body: AssignManagerDto) {
        return this.projectService.assignManager(id, body.projectManager, body.notes);
    }

    @Post(':id/notes')
    addNote(@Param('id') id: string, @Body() body: ProjectNoteDto) {
        return this.projectService.addNote(id, body);
    }

    @Delete(':id/notes/:noteId')
    removeNote(@Param('id') id: string, @Param('noteId') noteId: string) {
        return this.projectService.removeNote(id, noteId);
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.projectService.findOne(id);
    }

    @Patch(':id')
    update(@Param('id') id: string, @Body() updateProjectDto: UpdateProjectDto) {
        return this.projectService.update(id, updateProjectDto);
    }

    @Delete(':id')
    remove(@Param('id') id: string) {
        return this.projectService.remove(id);
    }

    @Patch(':id/handover-status')
    updateHandoverStatus(
        @Param('id') id: string,
        @Body('status') status: HandoverStatus
    ) {
        return this.projectService.updateHandoverStatus(id, status);
    }

    @Post(':id/attachments')
    @UseInterceptors(FilesInterceptor('files', 20, { fileFilter: documentFileFilter, limits: uploadLimits(20) }))
    uploadAttachments(
        @Param('id') id: string,
        @UploadedFiles() files: Array<Express.Multer.File>,
        @Body('category') category: AttachmentCategory,
        @Body('comments') comments?: string
    ) {
        return this.projectService.addAttachments(id, files, category, comments);
    }
}
