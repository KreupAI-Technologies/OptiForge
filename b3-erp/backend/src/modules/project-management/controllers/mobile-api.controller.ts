import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    NotFoundException,
    Param,
    Post,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AttachmentsService, UploadedFileLike } from '../../attachments/services/attachments.service';
import { FieldAttendanceService, GeoPoint } from '../services/field-attendance.service';
import { TASettlementService } from '../services/ta-settlement.service';
import { EmergencySpareService, SpareRequestInput } from '../services/emergency-spare.service';
import { SitePhotoEntity } from '../entities/site-photo.entity';

@Controller('mobile-api')
export class MobileController {
    constructor(
        private readonly fieldAttendance: FieldAttendanceService,
        private readonly attachments: AttachmentsService,
        private readonly taSettlementService: TASettlementService,
        private readonly emergencySpareService: EmergencySpareService,
        @InjectRepository(SitePhotoEntity)
        private readonly sitePhotoRepository: Repository<SitePhotoEntity>,
    ) { }

    /** Open projects the signed-in engineer works on. */
    @Get('my-schedule')
    getMySchedule() {
        return this.fieldAttendance.mySchedule();
    }

    /** Today's attendance and the open site visit. */
    @Get('attendance/today')
    attendanceToday() {
        return this.fieldAttendance.status();
    }

    @Post('check-in')
    checkIn(@Body() body: { projectId: string; location?: GeoPoint }) {
        return this.fieldAttendance.checkIn(body);
    }

    @Post('check-out')
    checkOut(@Body() body: { location?: GeoPoint; workSummary?: string }) {
        return this.fieldAttendance.checkOut(body ?? {});
    }

    /** The signed-in engineer's travel claim. */
    @Post('claim-ta')
    async claimTA(@Body() body: { projectId: string; amount: number; description: string; date?: string }) {
        return this.taSettlementService.createClaim(body);
    }

    @Post('request-spare')
    async requestSpare(@Body() body: SpareRequestInput & { partId?: string }) {
        return this.emergencySpareService.requestSpare({ ...body, partCode: body.partCode ?? body.partId });
    }

    @Get('photos/:projectId')
    async listSitePhotos(@Param('projectId') projectId: string) {
        return this.sitePhotoRepository.find({
            where: { projectId },
            order: { createdAt: 'DESC' },
        });
    }

    /** A site photo (multipart field `file`, image only), kept in file storage. */
    @Post('upload-photo/:projectId')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
    async uploadSitePhoto(
        @Param('projectId') projectId: string,
        @UploadedFile() file: UploadedFileLike | undefined,
        @Body() body: { description?: string },
    ) {
        if (!file) throw new BadRequestException('Photo file is required');
        if (!/^image\//.test(file.mimetype ?? '')) throw new BadRequestException('Only image files can be uploaded');
        const { fileUrl } = await this.attachments.storeForRecord(
            file,
            'project-site-photo',
            projectId,
            TenantContext.current()?.userId ?? null,
        );
        const photo = this.sitePhotoRepository.create({
            projectId,
            photoUrl: fileUrl,
            description: body?.description ?? '',
        });
        return this.sitePhotoRepository.save(photo);
    }

    @Delete('photo/:id')
    async deleteSitePhoto(@Param('id') id: string) {
        const result = await this.sitePhotoRepository.delete(id);
        if (result.affected === 0) throw new NotFoundException(`Site photo ${id} not found`);
        return { message: 'Photo deleted successfully' };
    }
}
