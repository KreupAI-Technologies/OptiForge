import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CAPAService } from '../services/capa.service';
import { CreateCAPADto, UpdateCAPADto, CAPAResponseDto } from '../dto';
import { CAPAActorDto, RejectCAPADto, VerifyCAPADto } from '../dto/capa-actions.dto';
import { actorOr } from '../../../common/tenancy/tenant-context';

@ApiTags('Quality - CAPA')
@Controller('quality/capa')
export class CAPAController {
  constructor(private readonly capaService: CAPAService) {}

  @Post()
  @ApiOperation({ summary: 'Create CAPA' })
  async create(@Body() createDto: CreateCAPADto): Promise<CAPAResponseDto> {
    return this.capaService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all CAPAs' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'ownerName', required: false })
  @ApiQuery({ name: 'ncrId', required: false })
  async findAll(
    @Query('status') status?: any,
    @Query('ownerName') ownerName?: string,
    @Query('ncrId') ncrId?: string,
  ): Promise<CAPAResponseDto[]> {
    return this.capaService.findAll({ status, ownerName, ncrId });
  }

  @Get('statistics')
  @ApiOperation({ summary: 'CAPA counts for the quality dashboard' })
  async statistics() {
    return this.capaService.statistics();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get CAPA by ID' })
  async findOne(@Param('id') id: string): Promise<CAPAResponseDto> {
    return this.capaService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update CAPA' })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateCAPADto,
  ): Promise<CAPAResponseDto> {
    return this.capaService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete CAPA' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.capaService.remove(id);
  }

  @Post(':id/initiate')
  @ApiOperation({ summary: 'Submit CAPA for approval' })
  async initiate(@Param('id') id: string, @Body() body: CAPAActorDto): Promise<CAPAResponseDto> {
    return this.capaService.initiate(id, actorOr(body.initiatedBy));
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve a submitted CAPA' })
  async approve(@Param('id') id: string, @Body() body: CAPAActorDto): Promise<CAPAResponseDto> {
    return this.capaService.approve(id, actorOr(body.approvedBy));
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject a submitted CAPA' })
  async reject(@Param('id') id: string, @Body() body: RejectCAPADto): Promise<CAPAResponseDto> {
    return this.capaService.reject(id, body.reason, actorOr(body.rejectedBy));
  }

  @Post(':id/start')
  @ApiOperation({ summary: 'Start work on an approved CAPA' })
  async start(@Param('id') id: string, @Body() body: CAPAActorDto): Promise<CAPAResponseDto> {
    return this.capaService.start(id, actorOr(body.startedBy));
  }

  @Post(':id/implement')
  @ApiOperation({ summary: 'Implement CAPA' })
  async implement(@Param('id') id: string, @Body() body: CAPAActorDto): Promise<CAPAResponseDto> {
    return this.capaService.implement(id, actorOr(body.implementedBy));
  }

  @Post(':id/submit-verification')
  @ApiOperation({ summary: 'Hand a worked CAPA to quality for verification' })
  async submitForVerification(
    @Param('id') id: string,
    @Body() body: CAPAActorDto,
  ): Promise<CAPAResponseDto> {
    return this.capaService.submitForVerification(id, actorOr(body.submittedBy));
  }

  @Post(':id/verify')
  @ApiOperation({ summary: 'Verify CAPA effectiveness' })
  async verify(@Param('id') id: string, @Body() body: VerifyCAPADto): Promise<CAPAResponseDto> {
    return this.capaService.verify(
      id,
      actorOr(body.verifiedBy),
      body.isEffective !== false,
      body.results,
    );
  }

  @Post(':id/close')
  @ApiOperation({ summary: 'Close CAPA' })
  async close(@Param('id') id: string, @Body() body: CAPAActorDto): Promise<CAPAResponseDto> {
    return this.capaService.close(id, actorOr(body.closedBy));
  }
}
