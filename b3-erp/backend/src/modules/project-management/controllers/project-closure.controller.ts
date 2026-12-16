import { Controller, Get, Post, Patch, Body, Param } from '@nestjs/common';
import { ProjectClosureService } from '../services/project-closure.service';
import { InitiateClosureDto, SignHandoverDto } from '../dto/pm-execution.dto';

@Controller('api/project-closure')
export class ProjectClosureController {
    constructor(private readonly service: ProjectClosureService) { }

    @Get('status/:projectId')
    getClosureStatus(@Param('projectId') projectId: string) {
        return this.service.getProjectClosureStatus(projectId);
    }

    @Post('initiate/:projectId')
    initiateHandover(
        @Param('projectId') projectId: string,
        @Body() body: InitiateClosureDto,
    ) {
        return this.service.initiateHandover(projectId, body);
    }

    @Patch('sign/:id')
    signHandover(@Param('id') id: string, @Body() data: SignHandoverDto) {
        return this.service.signHandover(id, data.signatory, data.title);
    }

    /** Rating and feedback after the client signed (signing already closed the project). */
    @Post('close/:projectId')
    closeProject(@Param('projectId') projectId: string, @Body() body: InitiateClosureDto) {
        return this.service.recordClosureFeedback(projectId, body);
    }

    @Get('certificate/:projectId')
    getCertificate(@Param('projectId') projectId: string) {
        return this.service.getCertificate(projectId);
    }
}
