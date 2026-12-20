import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Put,
    Query,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { assertSystemAdmin, CompanyService } from '../services/company.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { uploadLimits } from '../../../common/utils/file-upload.util';
import { UploadedFileLike } from '../../attachments/services/attachments.service';
import { Company } from '../entities/company.entity';

/**
 * Companies are tenants. Creating, listing and deleting them is for system
 * administrators; a company's own administrators read and edit only their
 * company's profile (GET/PUT companies/current).
 */
@Controller('companies')
export class CompanyController {
    constructor(private readonly companyService: CompanyService) { }

    @Get('current')
    current() {
        return this.companyService.findVisible(this.companyService.currentId());
    }

    @Put('current')
    updateCurrent(@Body(new EntityBodyPipe(Company)) body: Partial<Company>) {
        return this.companyService.updateProfile(this.companyService.currentId(), body as Record<string, unknown>);
    }

    /** Logo for letterheads and printed documents (multipart `file`, PNG or JPG). */
    @Post('current/logo')
    @UseInterceptors(FileInterceptor('file', { limits: { ...uploadLimits(), fileSize: 2 * 1024 * 1024 } }))
    uploadLogo(@UploadedFile() file: UploadedFileLike | undefined) {
        return this.companyService.setLogo(this.companyService.currentId(), file);
    }

    @Delete('current/logo')
    removeLogo() {
        return this.companyService.removeLogo(this.companyService.currentId());
    }

    @Post()
    create(@Body(new EntityBodyPipe(Company)) createCompanyDto: any) {
        assertSystemAdmin('create a company');
        return this.companyService.create(createCompanyDto);
    }

    @Get()
    findAll(@Query() query: any) {
        assertSystemAdmin('list companies');
        return this.companyService.findAll(query);
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.companyService.findVisible(id);
    }

    @Put(':id')
    update(@Param('id', ParseUUIDPipe) id: string, @Body(new EntityBodyPipe(Company)) updateCompanyDto: Partial<Company>) {
        return this.companyService.updateProfile(id, updateCompanyDto as Record<string, unknown>);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        assertSystemAdmin('delete a company');
        return this.companyService.remove(id);
    }
}
