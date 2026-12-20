
import {
    Controller,
    Post,
    Get,
    Param,
    Body,
    UseInterceptors,
    UploadedFile,
    Query,
    Req,
    BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DocumentService } from '../services/document.service';
import { documentFileFilter, uploadLimits } from '../../../common/utils/file-upload.util';
import { AUTHENTICATED } from '../../../common/access';
import { Permissions } from '../../../common/decorators/permissions.decorator';


@Controller('workflow/documents')
export class DocumentController {
    constructor(private readonly documentService: DocumentService) { }

    @Post('upload')
    @UseInterceptors(FileInterceptor('file', { fileFilter: documentFileFilter, limits: uploadLimits() }))

    async uploadDocument(
        @Req() req: any,
        @UploadedFile() file: any,
        @Body('projectId') projectId: string,
        @Body('documentType') documentType: string,
        @Body('metadata') metadata: string,
    ) {
        // The uploader is whoever is signed in, not a body field.
        const userId = req.user?.id;
        let parsedMetadata: Record<string, unknown> = {};
        if (metadata) {
            try {
                parsedMetadata = JSON.parse(metadata);
            } catch {
                throw new BadRequestException('metadata must be JSON');
            }
        }
        return this.documentService.uploadDocument(
            file,
            projectId,
            documentType,
            userId,
            parsedMetadata,
        );
    }

    @Post(':id/version')
    @UseInterceptors(FileInterceptor('file', { fileFilter: documentFileFilter, limits: uploadLimits() }))

    async createVersion(
        @Param('id') id: string,
        @Req() req: any,
        @UploadedFile() file: any,
        @Body('changeDescription') changeDescription: string,
    ) {
        const userId = req.user?.id;
        return this.documentService.createVersion(
            id,
            file,
            userId,
            changeDescription,
        );
    }

    @Get('versions')
    async getDocumentVersions(
        @Query('projectId') projectId: string,
        @Query('documentType') documentType: string,
        @Query('fileName') fileName: string,
    ) {
        return this.documentService.getDocumentVersions(
            projectId,
            documentType,
            fileName,
        );
    }

    @Get('compare')
    async compareVersions(
        @Query('docId1') docId1: string,
        @Query('docId2') docId2: string,
    ) {
        return this.documentService.compareVersions(docId1, docId2);
    }

    // Declared after the literal routes above so 'versions' and 'compare'
    // are not taken as document ids. PROJECT_VIEW holders, the uploader and
    // an approver assigned to the document may open it.
    @Permissions(AUTHENTICATED)
    @Get(':id')
    async getDocument(@Param('id') id: string, @Req() req: any) {
        return this.documentService.getDocumentFor(id, req.user);
    }

    @Post(':id/submit-approval')
    async submitForApproval(
        @Param('id') id: string,
        @Body('approverIds') approverIds: string[],
        @Req() req: any,
    ) {
        // The submitter is whoever is signed in, not a body field.
        return this.documentService.submitForApproval(id, approverIds, req.user?.id);
    }
}
